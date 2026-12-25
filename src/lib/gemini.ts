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

async function googleFetch(path: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const key = getKey();
  if (!key) throw new GeminiError("config", "Scanning isn't set up yet: GEMINI_API_KEY is missing on the server. You can still enter lines by hand.");
  try {
    return await fetch(`${BASE}/${path}`, {
      ...init,
      headers: { "content-type": "application/json", "x-goog-api-key": key, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(init.timeoutMs ?? 25_000),
    });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
      throw new GeminiError("timeout", "Reading the bill took too long. Try again, or enter the lines by hand.");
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

/** Google is busy / overloaded / timed out: worth trying again or on another model. */
function isTransient(status: number, body: string) {
  return status === 500 || status === 502 || status === 503 || status === 504 || /UNAVAILABLE|overloaded|DEADLINE_EXCEEDED/i.test(body);
}

function busyError(e: GeminiError) {
  return new GeminiError(
    "upstream",
    "Google's Gemini servers are busy right now. Try again in a minute, or enter the lines by hand.",
    e.reason,
    e.status,
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Call generateContent and return the text.
 * Google's free tier is often busy (503) or rate-limits one model (429), so this:
 *  1. tries the configured model (or the last one that worked), retrying once after a short pause if Google is busy,
 *  2. then moves down a list of other Flash models this key can use,
 *  3. and stops trying before `deadline` (epoch ms) so the request never runs past the server time limit.
 */
export async function generate(
  contents: Content[],
  generationConfig: Record<string, unknown>,
  opts: { perCallMs?: number; deadline?: number } = {},
): Promise<{ text: string; model: string }> {
  const perCallMs = opts.perCallMs ?? 25_000;
  const deadline = opts.deadline ?? Date.now() + 50_000;
  const first = lastGoodModel ?? configuredModel();
  const tried = new Set<string>();
  let queue = [first];
  let listed = false;
  let lastError: GeminiError | null = null;

  const nextModels = async () => {
    if (listed) return [];
    listed = true;
    const ranked = rankFlash(await cachedModels().catch(() => []));
    return ranked.filter((m) => !tried.has(m)).slice(0, 3);
  };

  while (true) {
    let model = queue.shift();
    if (!model) {
      queue = await nextModels();
      model = queue.shift();
      if (!model) break;
    }
    if (tried.has(model)) continue;
    tried.add(model);

    for (let attempt = 0; attempt < 2; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining < 4_000) {
        if (lastError?.code === "upstream") throw busyError(lastError);
        throw lastError ?? new GeminiError("timeout", "Reading the bill took too long. Try again, or enter the lines by hand.");
      }
      let res: Response;
      try {
        res = await googleFetch(`models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          body: JSON.stringify({ contents, generationConfig }),
          timeoutMs: Math.min(perCallMs, remaining - 1_000),
        });
      } catch (e) {
        // A slow model: don't wait on it again, move to the next one.
        if (e instanceof GeminiError && e.code === "timeout") {
          lastError = e;
          break;
        }
        throw e;
      }
      if (res.ok) {
        const json = await res.json();
        const parts: { text?: string; thought?: boolean }[] = json?.candidates?.[0]?.content?.parts ?? [];
        if (model !== lastGoodModel) console.warn(`Gemini: using model "${model}"`);
        lastGoodModel = model;
        return { text: parts.filter((p) => p.text && !p.thought).map((p) => p.text).join(""), model };
      }
      const body = await res.text().catch(() => "");
      console.error("Gemini error", res.status, model, body.slice(0, 300));
      lastError = explainGoogleError(res.status, body, model);
      if (isTransient(res.status, body)) {
        if (attempt === 0) {
          await sleep(1_200); // busy: one short pause, then retry the same model
          continue;
        }
        break; // still busy: next model
      }
      if (res.status === 404 || res.status === 429) break; // gone or out of quota on this model: next model
      throw lastError; // key / setup problems won't be fixed by another model
    }
    if (lastGoodModel === model) lastGoodModel = null;
  }
  if (lastError?.code === "upstream") throw busyError(lastError);
  throw lastError ?? new GeminiError("upstream", "The bill reader had a problem. Try again in a moment.");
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
    return { model, ok: false, message: e instanceof Error ? e.message : String(e), ms: Date.now() - t0 };
  }
}

export { configuredModel };
