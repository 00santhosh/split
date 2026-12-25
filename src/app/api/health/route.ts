import { NextResponse } from "next/server";
import { GeminiError, configuredModel, generate, keyInfo, listModels, pickFlash, rankFlash } from "@/lib/gemini";

export const maxDuration = 30;

/**
 * Setup check: open /api/health?passcode=YOUR_PASSCODE in a browser.
 * Reports whether the Gemini key is set and accepted, and which model works. Never shows the key.
 */
export async function GET(req: Request) {
  const passcode = process.env.APP_PASSCODE?.trim();
  const given = new URL(req.url).searchParams.get("passcode") ?? "";
  if (passcode && given !== passcode) {
    return NextResponse.json(
      { ok: false, problem: "Add your passcode to the address, like /api/health?passcode=YOUR_PASSCODE" },
      { status: 401 },
    );
  }

  const key = keyInfo();
  const report: Record<string, unknown> = {
    ok: false,
    passcodeSet: !!passcode,
    key,
    modelConfigured: configuredModel(),
  };

  if (!key.set) {
    report.problem = "GEMINI_API_KEY is not set on the server. In Vercel: Settings → Environment Variables → add GEMINI_API_KEY, then Redeploy.";
    return NextResponse.json(report);
  }
  if (key.looksSwapped) {
    report.problem = "The value of GEMINI_API_KEY is the text 'GEMINI_API_KEY'. Key and Value look swapped: Key = GEMINI_API_KEY, Value = the long key from Google.";
    return NextResponse.json(report);
  }

  // 1. Can the key list models at all?
  try {
    const models = await listModels();
    report.keyAccepted = true;
    report.flashModelsAvailable = rankFlash(models).slice(0, 8);
    report.modelConfiguredExists = models.includes(configuredModel());
    report.bestFlashModel = pickFlash(models);
  } catch (e) {
    report.keyAccepted = false;
    if (e instanceof GeminiError) {
      report.googleReason = e.reason;
      report.googleHttpStatus = e.status;
      report.problem = e.message;
    } else {
      report.problem = "Couldn't reach Google from the server.";
    }
    return NextResponse.json(report);
  }

  // 2. Can it actually generate? (tiny request, uses almost no quota)
  try {
    const r = await generate(
      [{ role: "user", parts: [{ text: "Reply with the single word OK." }] }],
      { temperature: 0, maxOutputTokens: 20 },
      { perCallMs: 12_000, deadline: Date.now() + 25_000 },
    );
    report.modelUsed = r.model;
    report.testReply = r.text.trim().slice(0, 40);
    report.ok = true;
    report.message = "Gemini is working. Scanning should work.";
  } catch (e) {
    if (e instanceof GeminiError) {
      report.googleReason = e.reason;
      report.googleHttpStatus = e.status;
      report.problem = e.message;
    } else {
      report.problem = "The test request to Gemini failed.";
    }
  }
  return NextResponse.json(report);
}
