import { blobToBase64, fitForUpload } from "./image";
import type { ScanResult } from "./scan-schema";

export type ScanErrorCode =
  | "unauthorized" | "config" | "bad_request" | "timeout" | "quota" | "upstream" | "bad_output" | "not_bill" | "offline";

export class ScanError extends Error {
  constructor(public code: ScanErrorCode, message: string) {
    super(message);
  }
}

const PASSCODE_KEY = "split.passcode";

export function getPasscode(): string {
  try {
    return localStorage.getItem(PASSCODE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setPasscode(code: string) {
  try {
    localStorage.setItem(PASSCODE_KEY, code);
  } catch {
    /* private mode: passcode only lasts this session */
  }
}

export async function scanBill(photos: Blob[], signal?: AbortSignal): Promise<{ result: ScanResult; attempts: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new ScanError("offline", "You're offline. Connect to the internet to scan, or enter the lines by hand.");
  }
  const ready = await fitForUpload(photos);
  const images = await Promise.all(ready.map(async (b) => ({ mimeType: "image/jpeg", data: await blobToBase64(b) })));

  let res: Response;
  try {
    res = await fetch("/api/scan", {
      method: "POST",
      headers: { "content-type": "application/json", "x-app-passcode": getPasscode() },
      body: JSON.stringify({ images }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(75_000)]) : AbortSignal.timeout(75_000),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    if (e instanceof Error && e.name === "TimeoutError") {
      throw new ScanError("timeout", "Reading the bill took too long. Try again, or enter the lines by hand.");
    }
    throw new ScanError("offline", "Couldn't reach the server. Check your connection and try again.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.result) {
    const code = (json?.error?.code as ScanErrorCode) ?? "upstream";
    const message = json?.error?.message ?? "Something went wrong reading the bill.";
    throw new ScanError(code, message);
  }
  return json;
}
