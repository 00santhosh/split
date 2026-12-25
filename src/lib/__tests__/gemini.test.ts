import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The model list this key actually returned from Google.
const LISTED = [
  "gemini-2.5-flash-preview-tts", "gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash",
  "gemini-2.5-flash-lite", "gemini-2.5-flash-image", "gemini-3-flash-preview", "gemini-3.1-flash-lite-preview",
  "gemini-3.1-flash-lite", "gemini-3.1-flash-image-preview", "gemini-3.1-flash-image", "gemini-3.1-flash-lite-image",
];

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
const busy = () => json(503, { error: { code: 503, message: "The model is overloaded. Please try again later.", status: "UNAVAILABLE" } });
const ok = (text: string) => json(200, { candidates: [{ content: { parts: [{ text }] } }] });
const modelList = () =>
  json(200, { models: LISTED.map((m) => ({ name: `models/${m}`, supportedGenerationMethods: ["generateContent"] })) });

async function freshModule() {
  vi.resetModules();
  return import("../gemini");
}

describe("rankFlash", () => {
  it("prefers stable full Flash models, newest first, and skips image/tts/aliases", async () => {
    const { rankFlash } = await freshModule();
    expect(rankFlash(LISTED)).toEqual([
      "gemini-2.5-flash",
      "gemini-3.1-flash-lite",
      "gemini-2.5-flash-lite",
      "gemini-3-flash-preview",
      "gemini-3.1-flash-lite-preview",
    ]);
  });
});

describe("generate", () => {
  const calls: string[] = [];
  beforeEach(() => {
    calls.length = 0;
    process.env.GEMINI_API_KEY = "AQ.test";
    delete process.env.GEMINI_MODEL;
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 50 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function stubGoogle(answer: (model: string, n: number) => Response) {
    const counts: Record<string, number> = {};
    vi.stubGlobal("fetch", async (url: string) => {
      const u = String(url);
      if (u.includes("/models?")) return modelList();
      const model = decodeURIComponent(u.match(/models\/([^:]+):/)![1]);
      calls.push(model);
      counts[model] = (counts[model] ?? 0) + 1;
      return answer(model, counts[model]);
    });
  }

  it("retries once when Google is busy, then succeeds on the same model", async () => {
    const { generate } = await freshModule();
    stubGoogle((_m, n) => (n === 1 ? busy() : ok("OK")));
    const r = await generate([{ role: "user", parts: [{ text: "hi" }] }], {});
    expect(r).toEqual({ text: "OK", model: "gemini-flash-latest" });
    expect(calls).toEqual(["gemini-flash-latest", "gemini-flash-latest"]);
  });

  it("moves to another Flash model when the default stays busy, and remembers it", async () => {
    const { generate } = await freshModule();
    stubGoogle((m) => (m === "gemini-flash-latest" ? busy() : ok("OK")));
    const r = await generate([{ role: "user", parts: [{ text: "hi" }] }], {});
    expect(r.model).toBe("gemini-2.5-flash");
    expect(calls).toEqual(["gemini-flash-latest", "gemini-flash-latest", "gemini-2.5-flash"]);
    calls.length = 0;
    await generate([{ role: "user", parts: [{ text: "again" }] }], {});
    expect(calls).toEqual(["gemini-2.5-flash"]);
  });

  it("gives a clear 'busy' message when every model is busy", async () => {
    const { generate } = await freshModule();
    stubGoogle(() => busy());
    await expect(generate([{ role: "user", parts: [{ text: "hi" }] }], {})).rejects.toMatchObject({
      code: "upstream",
      message: expect.stringContaining("busy"),
    });
    // Default model twice, then up to 3 fallbacks twice each.
    expect(calls.length).toBe(8);
  }, 20_000);

  it("does not hop models for a bad key", async () => {
    const { generate } = await freshModule();
    stubGoogle(() =>
      json(400, { error: { code: 400, message: "API key not valid.", status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } }),
    );
    await expect(generate([{ role: "user", parts: [{ text: "hi" }] }], {})).rejects.toMatchObject({ code: "config" });
    expect(calls).toEqual(["gemini-flash-latest"]);
  });
});
