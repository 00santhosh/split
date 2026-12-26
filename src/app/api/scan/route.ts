import { NextResponse } from "next/server";
import { z } from "zod";
import { checkBill } from "@/lib/check";
import { GeminiError, generate, getKey, type Content } from "@/lib/gemini";
import { SCAN_PROMPT, ScanResultSchema, geminiResponseSchema, scanToLines, type ScanResult } from "@/lib/scan-schema";

// Gemini can take a while on long bills, and we may retry once.
export const maxDuration = 60;

const PER_CALL_TIMEOUT_MS = 20_000;

const BodySchema = z.object({
  images: z
    .array(z.object({ mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().min(100) }))
    .min(1)
    .max(4),
});

type ErrorCode = "unauthorized" | "config" | "bad_request" | "timeout" | "quota" | "upstream" | "bad_output" | "not_bill";

function isSameSite(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const hosts = [req.headers.get("x-forwarded-host"), req.headers.get("host")].filter(Boolean);
  return hosts.some((h) => h!.split(",")[0].trim() === originHost);
}

function fail(code: ErrorCode, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

async function callGemini(contents: Content[], deadline: number): Promise<{ raw: string; parsed: ScanResult }> {
  const { text: raw } = await generate(
    contents,
    { temperature: 0, responseMimeType: "application/json", responseSchema: geminiResponseSchema },
    { perCallMs: PER_CALL_TIMEOUT_MS, deadline },
  );
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ScanFail("bad_output", "The bill reader returned something unexpected. Try again, or enter the lines by hand.");
  }
  const parsed = ScanResultSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Scan JSON failed validation", parsed.error.issues.slice(0, 5));
    throw new ScanFail("bad_output", "The bill reader returned incomplete data. Try again, or enter the lines by hand.");
  }
  return { raw, parsed: parsed.data };
}

class ScanFail extends Error {
  constructor(public code: ErrorCode, message: string) {
    super(message);
  }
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
  // Only accept scans sent from this app's own pages, so other websites can't use the free Gemini quota.
  // Browsers always send Origin on a POST, and it can't be changed by page scripts.
  if (!isSameSite(req)) {
    return fail("unauthorized", "Scanning only works from inside the app.", 403);
  }
  if (!getKey()) {
    return fail("config", "Scanning isn't set up yet: GEMINI_API_KEY is missing on the server. You can still enter lines by hand.", 503);
  }

  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail("bad_request", "Send 1 to 4 photos (JPG, PNG or WebP).", 400);

  const first: Content = {
    role: "user",
    parts: [...body.data.images.map((img) => ({ inlineData: img })), { text: SCAN_PROMPT }],
  };

  try {
    // Stay inside the 60 s server limit, retries and model fallbacks included.
    const deadline = Date.now() + 52_000;
    let attempt = await callGemini([first], deadline);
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
        ], deadline);
        attempts = 2;
        if (retry.parsed.is_bill && score(retry.parsed) <= score(attempt.parsed)) attempt = retry;
      } catch (e) {
        // Keep the first answer; the app will show the mismatch warning.
        console.error("Retry failed", e);
      }
    }
    return NextResponse.json({ result: attempt.parsed, attempts });
  } catch (e) {
    if (e instanceof ScanFail) return fail(e.code, e.message, 502);
    if (e instanceof GeminiError) {
      const status = e.code === "timeout" ? 504 : e.code === "quota" ? 429 : e.code === "config" ? 503 : 502;
      return fail(e.code, e.message, status);
    }
    console.error(e);
    return fail("upstream", "Something went wrong reading the bill. Try again, or enter the lines by hand.", 500);
  }
}
