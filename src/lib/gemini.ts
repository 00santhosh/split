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

/** Best general-purpose Flash model from a list: newest version, stable before preview, no lite/image/audio variants. */
export function pickFlash(models: string[]): string | null {
  const candidates = models.filter(
    (m) => /flash/.test(m) && !/lite|image|tts|audio|live|embedding|thinking|robotics|computer/.test(m),
  );
  const version = (m: string) => Number(m.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
  const isPreview = (m: string) => /preview|exp/.test(m);
  candidates.sort((a, b) => version(b) - version(a) || Number(isPreview(a)) - Number(isPreview(b)) || a.length - b.length);
  return candidates[0] ?? null;
}

// Remember a working fallback model for the life of this server instance.
let fallbackModel: string | null = null;

export type Content = {
  role: "user" | "model";
  parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[];
};

/** Call generateContent and return the text. If the configured model is gone (404), switch to the newest Flash model once. */
export async function generate(
  contents: Content[],
  generationConfig: Record<string, unknown>,
  timeoutMs = 25_000,
): Promise<{ text: string; model: string }> {
  let model = fallbackModel ?? configuredModel();
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await googleFetch(`models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      body: JSON.stringify({ contents, generationConfig }),
      timeoutMs,
    });
    if (res.ok) {
      const json = await res.json();
      const parts: { text?: string; thought?: boolean }[] = json?.candidates?.[0]?.content?.parts ?? [];
      return { text: parts.filter((p) => p.text && !p.thought).map((p) => p.text).join(""), model };
    }
    const body = await res.text().catch(() => "");
    console.error("Gemini error", res.status, model, body.slice(0, 500));
    if (res.status === 404 && attempt === 0) {
      const next = pickFlash(await listModels().catch(() => []));
      if (next && next !== model) {
        console.warn(`Model "${model}" not found; switching to "${next}"`);
        fallbackModel = model = next;
        continue;
      }
    }
    throw explainGoogleError(res.status, body, model);
  }
  throw new GeminiError("upstream", "The bill reader had a problem. Try again in a moment.");
}

export { configuredModel };
