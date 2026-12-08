/**
 * Shrink a photo before upload and before saving.
 * Receipts are tall and thin, so we cap the long edge and the total pixel count rather than just the width,
 * which keeps small print readable on long bills.
 */
const MAX_EDGE = 2400;
const MAX_PIXELS = 2_600_000;

export async function compressImage(file: Blob, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) throw new Error("This file isn't an image we can read. Try a JPG or PNG photo.");
  const { width, height } = bitmap;
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't process the photo on this device.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality));
  if (!blob) throw new Error("Couldn't compress the photo.");
  return blob;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    bin += String.fromCharCode(...buf.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/** Vercel rejects request bodies over 4.5 MB; stay well under after base64 (+33%). */
export const MAX_UPLOAD_BYTES = 3_200_000;

/** Re-compress harder until all photos together fit the upload limit. */
export async function fitForUpload(photos: Blob[]): Promise<Blob[]> {
  let out = photos;
  for (const q of [0.7, 0.6, 0.5]) {
    if (out.reduce((s, b) => s + b.size, 0) <= MAX_UPLOAD_BYTES) return out;
    out = await Promise.all(photos.map((p) => compressImage(p, q)));
  }
  if (out.reduce((s, b) => s + b.size, 0) > MAX_UPLOAD_BYTES) {
    throw new Error("These photos are too large to send together. Try fewer photos.");
  }
  return out;
}
