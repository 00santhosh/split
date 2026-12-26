import { NextResponse } from "next/server";
import { GeminiError, configuredModel, fallbackCandidates, keyInfo, listModels, probeModel, rankFlash } from "@/lib/gemini";

export const maxDuration = 30;

/**
 * Setup check: open /api/health?passcode=YOUR_PASSCODE in a browser.
 * Reports whether the Gemini key is set and accepted, then tries several models side by side
 * and shows exactly what Google answered for each. Never shows the key.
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
    serverRegion: process.env.VERCEL_REGION ?? "local",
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
  let all: string[] = [];
  try {
    all = await listModels();
    report.keyAccepted = true;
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

  // 2. Try the main model, the backups the scanner would race, and the next best Flash models, all at once.
  const backups = fallbackCandidates(all, new Set([configuredModel()]));
  const models = [...new Set([configuredModel(), ...backups, ...rankFlash(all)])].slice(0, 6);
  report.backupModels = backups;
  const results = await Promise.all(models.map((m) => probeModel(m, 20_000)));
  report.modelTests = results;
  const working = results.filter((r) => r.ok).map((r) => r.model);
  report.workingModels = working;

  if (working.length) {
    report.ok = true;
    report.message = `Gemini is working with: ${working.join(", ")}. Scanning should work.`;
  } else {
    const statuses = new Set(results.map((r) => r.httpStatus));
    report.problem =
      statuses.size === 1 && statuses.has(503)
        ? "Every model answered 503 UNAVAILABLE. Send this page to Claude: the messages in modelTests say why."
        : "No model answered. Send this page to Claude: modelTests shows what Google said for each model.";
  }
  return NextResponse.json(report);
}
