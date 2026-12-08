import { NextResponse } from "next/server";
import { z } from "zod";
import { checkBill } from "@/lib/check";
import { SCAN_PROMPT, ScanResultSchema, geminiResponseSchema, scanToLines, type ScanResult } from "@/lib/scan-schema";

// Gemini can take a while on long bills, and we may retry once.
export const maxDuration = 60;

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const PER_CALL_TIMEOUT_MS = 25_000;

const BodySchema = z.object({
  images: z
    .array(z.object({ mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().min(100) }))
    .min(1)
    .max(4),
});

type ErrorCode = "unauthorized" | "config" | "bad_request" | "timeout" | "quota" | "upstream" | "bad_output" | "not_bill";

function fail(code: ErrorCode, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };
type Content = { role: "user" | "model"; parts: Part[] };

class GeminiError extends Error {
  constructor(public code: ErrorCode, message: string) {
    super(message);
  }
}

async function callGemini(contents: Content[]): Promise<{ raw: string; parsed: ScanResult }> {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  let res: Response;
  try {
    res = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key! },
      body: JSON.stringify({
        contents,
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: geminiResponseSchema,
        },
      }),
      signal: AbortSignal.timeout(PER_CALL_TIMEOUT_MS),
    });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
      throw new GeminiError("timeout", "Reading the bill took too long. Try again, or enter the lines by hand.");
    }
    throw new GeminiError("upstream", "Couldn't reach the bill reader. Check the connection and try again.");
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("Gemini error", res.status, detail.slice(0, 500));
    if (res.status === 429) {
      throw new GeminiError("quota", "The free scan limit is used up for now. Wait a minute (or until tomorrow), or enter the lines by hand.");
    }
    if (res.status === 400 && /api key/i.test(detail)) {
      throw new GeminiError("config", "The Gemini API key is not valid. Check GEMINI_API_KEY on the server.");
    }
    if (res.status === 404) {
      throw new GeminiError("config", `The model "${model}" isn't available. Set GEMINI_MODEL to a current Gemini model.`);
    }
    throw new GeminiError("upstream", "The bill reader had a problem. Try again in a moment.");
  }

  const json = await res.json();
  const parts: { text?: string; thought?: boolean }[] = json?.candidates?.[0]?.content?.parts ?? [];
  const raw = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("");
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new GeminiError("bad_output", "The bill reader returned something unexpected. Try again, or enter the lines by hand.");
  }
  const parsed = ScanResultSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Scan JSON failed validation", parsed.error.issues.slice(0, 5));
    throw new GeminiError("bad_output", "The bill reader returned incomplete data. Try again, or enter the lines by hand.");
  }
  return { raw, parsed: parsed.data };
}

function mismatchNote(r: ScanResult): string | null {
  const { lines, bill } = scanToLines(r);
  const check = checkBill(lines, bill);
  if (check.ok) return null;
  const suspects = check.suspectLineIds
    .map((id) => {
      const i = lines.findIndex((l) => l.id === id);
      return i >= 0 ? `line ${i + 1} "${lines[i].originalName}": ${check.reasons[id]}` : null;
    })
    .filter(Boolean);
  return [
    "Your JSON does not match the bill:",
    ...check.issues.map((i) => `- ${i.message}`),
    ...(suspects.length ? ["Likely wrong:", ...suspects.map((s) => `- ${s}`)] : []),
    "Look at the photo again carefully: check each quantity, price and line total, missed or doubled lines, and discounts / round-off. Return the corrected full JSON. If the bill itself really doesn't add up, return what is printed.",
  ].join("\n");
}

function score(r: ScanResult) {
  const { lines, bill } = scanToLines(r);
  const c = checkBill(lines, bill);
  return (c.diff === null ? 0 : Math.abs(c.diff)) + c.issues.length;
}

export async function POST(req: Request) {
  // Simple shared passcode so strangers can't use up the free Gemini quota.
  const passcode = process.env.APP_PASSCODE;
  if (passcode && req.headers.get("x-app-passcode") !== passcode) {
    return fail("unauthorized", "Enter the app passcode to scan bills.", 401);
  }
  if (!process.env.GEMINI_API_KEY) {
    return fail("config", "Scanning isn't set up yet: GEMINI_API_KEY is missing on the server. You can still enter lines by hand.", 503);
  }

  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail("bad_request", "Send 1 to 4 photos (JPG, PNG or WebP).", 400);

  const first: Content = {
    role: "user",
    parts: [...body.data.images.map((img) => ({ inlineData: img })), { text: SCAN_PROMPT }],
  };

  try {
    let attempt = await callGemini([first]);
    let attempts = 1;
    if (!attempt.parsed.is_bill) {
      return fail("not_bill", "This doesn't look like a bill. Try another photo, or enter the lines by hand.", 422);
    }
    const note = mismatchNote(attempt.parsed);
    if (note && attempt.parsed.lines.length > 0) {
      try {
        const retry = await callGemini([
          first,
          { role: "model", parts: [{ text: attempt.raw }] },
          { role: "user", parts: [{ text: note }] },
        ]);
        attempts = 2;
        if (retry.parsed.is_bill && score(retry.parsed) <= score(attempt.parsed)) attempt = retry;
      } catch (e) {
        // Keep the first answer; the app will show the mismatch warning.
        console.error("Retry failed", e);
      }
    }
    return NextResponse.json({ result: attempt.parsed, attempts });
  } catch (e) {
    if (e instanceof GeminiError) {
      const status = e.code === "timeout" ? 504 : e.code === "quota" ? 429 : e.code === "config" ? 503 : 502;
      return fail(e.code, e.message, status);
    }
    console.error(e);
    return fail("upstream", "Something went wrong reading the bill. Try again, or enter the lines by hand.", 500);
  }
}
