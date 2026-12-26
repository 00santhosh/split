/**
 * Server-only Gemini helpers: reading the key, picking a model, calling generateContent,
 * and turning Google's errors into messages a person can act on.
 * Never import this from client code: it reads the API key.
 */

const BASE = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_MODEL = "gemini-flash-latest";

export type GeminiErrorCode = "config" | "timeout" | "quota" | "upstream";

export class GeminiError extends Error {
  constructor(
    public code: GeminiErrorCode,
    message: string,
    /** Google's own reason code, e.g. API_KEY_INVALID, for the health check and logs. */
    public reason?: string,
    public status?: number,
  ) {
    super(message);
  }
}

/** The key as set in the environment, cleaned of stray spaces, line breaks and quotes from pasting. */
export function getKey(): string {
  return (process.env.GEMINI_API_KEY ?? "").trim().replace(/^["']|["']$/g, "").trim();
}

export function keyInfo() {
  const raw = process.env.GEMINI_API_KEY ?? "";
  const key = getKey();
  return {
    set: key.length > 0,
    format: key.startsWith("AIza") ? "AIza (classic)" : key.startsWith("AQ.") ? "AQ. (new)" : key ? "unrecognised" : "missing",
    length: key.length,
    hadExtraSpacesOrQuotes: raw !== key,
    /** Looks like the variable NAME was pasted as the value, or vice versa. */
    looksSwapped: /^GEMINI_API_KEY$/i.test(key),
  };
}

function configuredModel() {
  return (process.env.GEMINI_MODEL ?? "").trim() || DEFAULT_MODEL;
}

/** Parse Google's error body: { error: { code, message, status, details: [{ reason }] } }. */
function parseGoogleError(text: string): { message: string; status: string; reason: string } {
  try {
    const e = JSON.parse(text)?.error ?? {};
    const reason = (e.details ?? []).find((d: { reason?: string }) => d?.reason)?.reason ?? "";
    return { message: String(e.message ?? ""), status: String(e.status ?? ""), reason: String(reason) };
  } catch {
    return { message: text.slice(0, 200), status: "", reason: "" };
  }
}

/** Turn an HTTP error from Google into a clear, actionable GeminiError. */
export function explainGoogleError(httpStatus: number, body: string, model: string): GeminiError {
  const g = parseGoogleError(body);
  const reason = g.reason || g.status || String(httpStatus);
  const text = `${g.message} ${g.reason} ${g.status}`;

  if (httpStatus === 429 || g.status === "RESOURCE_EXHAUSTED") {
    if (/limit:\s*0\b/.test(text)) {
      return new GeminiError("quota", `Google gives this key no free quota for "${model}". Try a different model (set GEMINI_MODEL), or check the key's project in Google AI Studio.`, reason, httpStatus);
    }
    return new GeminiError("quota", "The free scan limit is used up for now. Wait a minute (or until tomorrow), or enter the lines by hand.", reason, httpStatus);
  }
  if (/ACCESS_TOKEN_TYPE_UNSUPPORTED/.test(text)) {
    return new GeminiError("config", "Google rejected this API key (ACCESS_TOKEN_TYPE_UNSUPPORTED). In Google AI Studio, delete the key, create a new one, copy it with the Copy key button, paste it into GEMINI_API_KEY in Vercel and redeploy.", reason, httpStatus);
  }
  if (/API_KEY_INVALID|API key not valid|API_KEY_.*INVALID/i.test(text) || (httpStatus === 400 && /api key/i.test(text))) {
    return new GeminiError("config", "Google says the API key is not valid. Copy it again from Google AI Studio (Copy key button), paste it as the value of GEMINI_API_KEY in Vercel, then redeploy.", reason, httpStatus);
  }
  if (/SERVICE_DISABLED|has not been used in project|is disabled/i.test(text)) {
    return new GeminiError("config", "The Gemini API is switched off for this key's Google project. Create the key from Google AI Studio (aistudio.google.com/apikey), which turns it on, and use that key.", reason, httpStatus);
  }
  if (/API_KEY_SERVICE_BLOCKED|API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_IP_ADDRESS_BLOCKED|API_KEY_.*BLOCKED/i.test(text)) {
    return new GeminiError("config", "This API key has restrictions that block the Gemini API. In Google Cloud Console → Credentials, remove the key's restrictions, or create a fresh key in AI Studio.", reason, httpStatus);
  }
  if (/FAILED_PRECONDITION|User location is not supported|not available in your country/i.test(text)) {
    return new GeminiError("config", "Google won't serve the free Gemini API for this request's location. The Vercel server region may need to change (Project → Settings → Functions → region, e.g. Mumbai bom1).", reason, httpStatus);
  }
  if (httpStatus === 401 || httpStatus === 403) {
    return new GeminiError("config", `Google refused the API key (${reason}). Create a new key in Google AI Studio, update GEMINI_API_KEY in Vercel and redeploy.`, reason, httpStatus);
  }
  if (httpStatus === 404) {
    return new GeminiError("config", `The model "${model}" isn't available. Set GEMINI_MODEL to a current Gemini Flash model.`, reason, httpStatus);
  }
  return new GeminiError("upstream", `The bill reader had a problem (${reason}). Try again in a moment.`, reason, httpStatus);
}

async function googleFetch(path: string, init: RequestInit & { timeoutMs?: number; cancel?: AbortSignal } = {}) {
  const key = getKey();
  if (!key) throw new GeminiError("config", "Scanning isn't set up yet: GEMINI_API_KEY is missing on the server. You can still enter lines by hand.");
  const { timeoutMs, cancel, ...rest } = init;
  const timeout = AbortSignal.timeout(timeoutMs ?? 25_000);
  try {
    return await fetch(`${BASE}/${path}`, {
      ...rest,
      headers: { "content-type": "application/json", "x-goog-api-key": key, ...(rest.headers ?? {}) },
      signal: cancel ? AbortSignal.any([timeout, cancel]) : timeout,
    });
  } catch (e) {
    if (cancel?.aborted) throw new GeminiError("upstream", "Cancelled: another model answered first.", "CANCELLED");
    if (timeout.aborted || (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError"))) {
      throw new GeminiError("timeout", `No answer within ${Math.round((timeoutMs ?? 25_000) / 1000)} s (Google is slow or overloaded).`, "TIMEOUT");
    }
    throw new GeminiError("upstream", "Couldn't reach Google's Gemini service. Try again in a moment.");
  }
}

interface ModelInfo {
  name: string;
  supportedGenerationMethods?: string[];
}

/** Models this key can call generateContent on, newest first. */
export async function listModels(): Promise<string[]> {
  const res = await googleFetch("models?pageSize=200", { method: "GET", timeoutMs: 10_000 });
  if (!res.ok) throw explainGoogleError(res.status, await res.text().catch(() => ""), "(listing models)");
  const json = (await res.json()) as { models?: ModelInfo[] };
  return (json.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""));
}

const isPreview = (m: string) => /preview|exp/.test(m);
const version = (m: string) => Number(m.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
const isGeneralFlash = (m: string) =>
  /flash/.test(m) && !/image|tts|audio|live|embedding|thinking|robotics|computer|-latest$/.test(m);

/**
 * General-purpose Flash models from a list, best first:
 * stable before preview (previews get tiny free quotas), then newest, full Flash before Flash-Lite.
 */
export function rankFlash(models: string[]): string[] {
  return models
    .filter(isGeneralFlash)
    .sort(
      (a, b) =>
        Number(isPreview(a)) - Number(isPreview(b)) ||
        Number(/lite/.test(a)) - Number(/lite/.test(b)) ||
        version(b) - version(a) ||
        a.length - b.length,
    );
}

export function pickFlash(models: string[]): string | null {
  return rankFlash(models)[0] ?? null;
}

// Model list cached per server instance for an hour (listing is a separate, free call).
let modelCache: { at: number; models: string[] } | null = null;
async function cachedModels(): Promise<string[]> {
  if (modelCache && Date.now() - modelCache.at < 3_600_000) return modelCache.models;
  const models = await listModels();
  modelCache = { at: Date.now(), models };
  return models;
}

// The last model that answered, tried first next time.
let lastGoodModel: string | null = null;

export type Content = {
  role: "user" | "model";
  parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[];
};

/**
 * Backup models to race when the main one is busy. Deliberately varied, because when Google is
 * overloaded the newest models are usually the busiest: the newest full Flash, the older
 * gemini-2.5-flash (or the next full Flash), and the best Flash-Lite.
 */
export function fallbackCandidates(models: string[], exclude: Set<string>): string[] {
  const ranked = rankFlash(models).filter((m) => !exclude.has(m));
  const full = ranked.filter((m) => !/lite/.test(m));
  const lite = ranked.filter((m) => /lite/.test(m));
  const older = models.includes("gemini-2.5-flash") && !exclude.has("gemini-2.5-flash") ? "gemini-2.5-flash" : full[1];
  return [...new Set([full[0], older, lite[0]].filter((m): m is string => !!m))];
}

type CallResult = { ok: true; text: string; model: string } | { ok: false; error: GeminiError; retryable: boolean };

async function callOnce(
  model: string,
  body: string,
  timeoutMs: number,
  cancel?: AbortSignal,
): Promise<CallResult> {
  let res: Response;
  try {
    res = await googleFetch(`models/${encodeURIComponent(model)}:generateContent`, { method: "POST", body, timeoutMs, cancel });
  } catch (e) {
    const error = e instanceof GeminiError ? e : new GeminiError("upstream", "Couldn't reach Google's Gemini service.");
    return { ok: false, error, retryable: error.code !== "config" };
  }
  if (res.ok) {
    const json = await res.json();
    const parts: { text?: string; thought?: boolean }[] = json?.candidates?.[0]?.content?.parts ?? [];
    return { ok: true, model, text: parts.filter((p) => p.text && !p.thought).map((p) => p.text).join("") };
  }
  const text = await res.text().catch(() => "");
  console.error("Gemini error", res.status, model, text.slice(0, 300));
  const error = explainGoogleError(res.status, text, model);
  // Busy, slow, gone (404) or out of quota on this model: another model may still work.
  // Key / setup problems won't be fixed by switching models.
  const retryable = isTransient(res.status, text) || res.status === 404 || res.status === 429;
  return { ok: false, error, retryable };
}

/** Google is busy / overloaded / timed out: worth trying again or on another model. */
function isTransient(status: number, body: string) {
  return status === 500 || status === 502 || status === 503 || status === 504 || /UNAVAILABLE|overloaded|high demand|DEADLINE_EXCEEDED/i.test(body);
}

function busyError(e?: GeminiError) {
  return new GeminiError(
    "upstream",
    "Google's Gemini servers are busy right now. Try again in a minute, or enter the lines by hand.",
    e?.reason,
    e?.status,
  );
}

/** Pick the most useful error to show when nothing worked. */
function finalError(errors: GeminiError[]): GeminiError {
  const real = errors.filter((e) => e.reason !== "CANCELLED");
  const config = real.find((e) => e.code === "config" && e.status !== 404);
  if (config) return config;
  if (real.length && real.every((e) => e.code === "quota")) return real[0];
  return busyError(real[0]);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Call generateContent and return the text. Google's free tier is often overloaded, so:
 *  1. try the main model (the configured one, or whichever answered last time);
 *     if it says "busy" straight away, pause briefly and try it once more;
 *  2. if it still fails, ask three different backup models at the same time and use the first answer,
 *     cancelling the others;
 *  3. never run past `deadline` (epoch ms), so the request stays inside the server time limit.
 */
export async function generate(
  contents: Content[],
  generationConfig: Record<string, unknown>,
  opts: { perCallMs?: number; deadline?: number } = {},
): Promise<{ text: string; model: string }> {
  const perCallMs = opts.perCallMs ?? 20_000;
  const deadline = opts.deadline ?? Date.now() + 50_000;
  const body = JSON.stringify({ contents, generationConfig });
  const left = () => deadline - Date.now() - 1_000;
  const errors: GeminiError[] = [];

  // 1. Main model.
  const primary = lastGoodModel ?? configuredModel();
  for (let attempt = 0; attempt < 2; attempt++) {
    if (left() < 3_000) break;
    const r = await callOnce(primary, body, Math.min(perCallMs, left()));
    if (r.ok) {
      lastGoodModel = primary;
      return r;
    }
    errors.push(r.error);
    if (!r.retryable) throw r.error;
    // Only an instant "busy" is worth one quick retry; a timeout or quota error is not.
    const quickBusy = r.error.code === "upstream" && r.error.reason !== "TIMEOUT";
    if (attempt === 0 && quickBusy && left() > perCallMs + 3_000) {
      await sleep(1_200);
      continue;
    }
    break;
  }
  if (lastGoodModel === primary) lastGoodModel = null;

  // 2. Race several different backup models.
  const backups = fallbackCandidates(await cachedModels().catch(() => []), new Set([primary]));
  if (backups.length === 0 || left() < 3_000) throw finalError(errors);
  const race = new AbortController();
  const timeoutMs = left();
  try {
    const winner = await Promise.any(
      backups.map(async (m) => {
        const r = await callOnce(m, body, timeoutMs, race.signal);
        if (r.ok) return r;
        errors.push(r.error);
        throw r.error;
      }),
    );
    race.abort();
    console.warn(`Gemini: "${primary}" failed, answered by "${winner.model}"`);
    lastGoodModel = winner.model;
    return winner;
  } catch {
    throw finalError(errors);
  }
}

export interface ProbeResult {
  model: string;
  ok: boolean;
  httpStatus?: number;
  googleStatus?: string;
  reason?: string;
  /** Google's own message, shortened. Never contains the key. */
  message?: string;
  ms: number;
}

/** One tiny request to one model, no retries: for the health check. */
export async function probeModel(model: string, timeoutMs = 12_000): Promise<ProbeResult> {
  const t0 = Date.now();
  try {
    const res = await googleFetch(`models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Reply with the single word OK." }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 20 },
      }),
      timeoutMs,
    });
    const ms = Date.now() - t0;
    if (res.ok) return { model, ok: true, httpStatus: res.status, ms };
    const g = parseGoogleError(await res.text().catch(() => ""));
    return { model, ok: false, httpStatus: res.status, googleStatus: g.status, reason: g.reason, message: g.message.slice(0, 220), ms };
  } catch (e) {
    const reason = e instanceof GeminiError ? e.reason : undefined;
    return { model, ok: false, reason, message: e instanceof Error ? e.message : String(e), ms: Date.now() - t0 };
  }
}

export { configuredModel };
