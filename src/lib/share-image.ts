/**
 * Draws one person's share of a bill as a receipt-style PNG, ready to send on WhatsApp.
 * Runs entirely in the browser (canvas), so it works offline and nothing leaves the phone
 * until the person chooses to share it.
 */
import { avatarSrc, personGradient } from "./colors";
import { formatMoney } from "./money";
import { formatBillDate } from "./share";
import type { PersonSummary } from "./split";
import type { Split, SplitPerson } from "./types";

const W = 1080;
const CARD_X = 60;
const CARD_W = W - CARD_X * 2;
const PAD = 72; // inner padding of the receipt
const INK = "#16151f";
const INK_2 = "#545266";
const INK_3 = "#686679";
const BRAND = "#5546d1";
const LINE = "#e2e0ee";

function cssVar(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

function dashed(ctx: CanvasRenderingContext2D, y: number) {
  ctx.save();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.moveTo(CARD_X + PAD, y);
  ctx.lineTo(CARD_X + CARD_W - PAD, y);
  ctx.stroke();
  ctx.restore();
}

/** Receipt outline: rounded top, zig-zag bottom. */
function receiptPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = 56;
  const tooth = 30;
  const depth = 18;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  const n = Math.round(w / tooth);
  const step = w / n;
  for (let i = 1; i <= n; i++) {
    ctx.lineTo(x + w - step * i + step / 2, y + h - depth);
    ctx.lineTo(x + w - step * i, y + h);
  }
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  person: SplitPerson,
  cx: number,
  cy: number,
  r: number,
  img: HTMLImageElement | null,
  highlight: boolean,
) {
  const [from, to] = personGradient(person.colorIndex);
  ctx.save();
  // Ring: the person's gradient for the one this image is for, white for the rest.
  if (highlight) {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(40,30,110,0.18)";
  ctx.shadowBlur = highlight ? 0 : 18;
  ctx.shadowOffsetY = highlight ? 0 : 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = to;
  ctx.globalAlpha = 0.22;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  if (img) {
    const s = r * 1.75;
    ctx.drawImage(img, cx - s / 2, cy - s / 2 + r * 0.1, s, s);
  }
  ctx.restore();
}

export interface ShareImageInput {
  split: Split;
  person: PersonSummary;
}

export async function renderShareImage({ split, person }: ShareImageInput): Promise<Blob> {
  const sans = cssVar("--font-dm-sans", "system-ui, sans-serif");
  const display = cssVar("--font-jakarta", sans);
  await Promise.all(
    [`500 30px ${sans}`, `600 36px ${sans}`, `700 36px ${sans}`, `800 120px ${display}`, `700 56px ${display}`].map((f) =>
      document.fonts.load(f, "₹0Aa").catch(() => []),
    ),
  );

  const me = split.people.find((p) => p.id === person.personId);
  if (!me) throw new Error("This person isn't in the split any more.");
  const payer = split.people.find((p) => p.id === split.payerId);
  const others = split.people.filter((p) => p.id !== me.id);
  const shown = [me, ...others].slice(0, 6);
  const images = await Promise.all(shown.map((p) => loadImage(avatarSrc(p))));
  const sparkleImg = await loadImage("/3d/o-receipt.webp");

  const items = person.items;
  const noteFor = (it: (typeof items)[number]) =>
    it.kind === "extra" ? (it.amount < 0 ? "Discount, your share" : "Charge, your share") : it.kind === "shared" ? `Shared${it.note ? ` · ${it.note}` : ""}` : it.note ?? "";
  // Lines with a note under the name need more room.
  const rowH = items.map((it) => (noteFor(it) ? 96 : 66));
  const rowY = rowH.map((_, i) => rowH.slice(0, i).reduce((s, h) => s + h, 0));
  const listH = items.length ? rowH.reduce((s, h) => s + h, 0) : 96;
  const headerTop = CARD_X + 28;
  const headerH = 460;
  const avatarsY = headerTop + headerH; // avatars sit on the header's bottom edge
  const infoTop = avatarsY + 120;
  const listTop = infoTop + 190;
  const itemsTop = listTop + 70;
  const totalsTop = itemsTop + listH + 30;
  const footerTop = totalsTop + 230;
  const cardH = footerTop + 120 - CARD_X;
  const H = cardH + CARD_X * 2 + 10;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.textBaseline = "alphabetic";

  // Page: soft lavender with blurred accent glows.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#efedff");
  bg.addColorStop(1, "#f9f8ff");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (const [x, y, r, c] of [
    [W - 80, 140, 320, "rgba(255,92,147,0.18)"],
    [60, H - 200, 360, "rgba(59,130,246,0.14)"],
    [W - 120, H * 0.6, 260, "rgba(255,138,61,0.12)"],
  ] as const) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Receipt card.
  ctx.save();
  ctx.shadowColor = "rgba(60,40,160,0.16)";
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = "#ffffff";
  receiptPath(ctx, CARD_X, CARD_X, CARD_W, cardH);
  ctx.fill();
  ctx.restore();

  // Header: violet gradient with light streaks and sparkles.
  const hx = CARD_X + 28;
  const hw = CARD_W - 56;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(hx, headerTop, hw, headerH, 44);
  ctx.clip();
  const hg = ctx.createLinearGradient(hx, headerTop, hx + hw, headerTop + headerH);
  hg.addColorStop(0, "#4a3bcc");
  hg.addColorStop(0.8, "#6553ea");
  hg.addColorStop(1, "#a08ff8");
  ctx.fillStyle = hg;
  ctx.fillRect(hx, headerTop, hw, headerH);
  ctx.fillStyle = "rgba(255,255,255,0.09)";
  ctx.beginPath();
  ctx.moveTo(hx + hw * 0.55, headerTop);
  ctx.lineTo(hx + hw * 0.72, headerTop);
  ctx.lineTo(hx + hw * 0.42, headerTop + headerH);
  ctx.lineTo(hx + hw * 0.25, headerTop + headerH);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath();
  ctx.moveTo(hx + hw * 0.8, headerTop);
  ctx.lineTo(hx + hw * 0.88, headerTop);
  ctx.lineTo(hx + hw * 0.58, headerTop + headerH);
  ctx.lineTo(hx + hw * 0.5, headerTop + headerH);
  ctx.fill();
  const glow = ctx.createRadialGradient(hx + hw * 0.3, headerTop, 0, hx + hw * 0.3, headerTop, 420);
  glow.addColorStop(0, "rgba(255,255,255,0.14)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(hx, headerTop, hw, headerH);
  sparkle(ctx, hx + hw - 90, headerTop + 110, 22, "rgba(255,255,255,0.9)");
  sparkle(ctx, hx + hw - 140, headerTop + 170, 12, "rgba(255,255,255,0.7)");
  sparkle(ctx, hx + 110, headerTop + 300, 10, "rgba(255,255,255,0.6)");
  if (sparkleImg) {
    ctx.save();
    ctx.translate(hx + hw - 70, headerTop + headerH - 120);
    ctx.rotate(-0.25);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(sparkleImg, -80, -80, 160, 160);
    ctx.restore();
  }
  ctx.restore();

  // Header text.
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 34px ${display}`;
  ctx.textAlign = "left";
  ctx.fillText("Split", hx + 44, headerTop + 74);
  const date = formatBillDate(split.bill.billDate) || new Date(split.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  ctx.font = `600 28px ${sans}`;
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(date, hx + hw - 44, headerTop + 72);

  ctx.textAlign = "center";
  const pillText = "YOUR SHARE";
  ctx.font = `700 26px ${sans}`;
  const pw = ctx.measureText(pillText).width + 64;
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(W / 2 - pw / 2, headerTop + 118, pw, 56, 28);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(pillText, W / 2, headerTop + 156);

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 120px ${display}`;
  ctx.fillText(formatMoney(person.total), W / 2, headerTop + 300);
  ctx.font = `600 36px ${sans}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(fit(ctx, `${me.name} owes ${payer?.name ?? ""}`, hw - 120), W / 2, headerTop + 362);

  // Avatars on the header's edge: this person first, bigger, with their colour ring.
  const sizes = shown.map((_, i) => (i === 0 ? 74 : 56));
  const gap = 26;
  const total = sizes.reduce((s, r) => s + r * 2 + 16, 0) + gap * (shown.length - 1);
  let x = W / 2 - total / 2;
  for (let i = 0; i < shown.length; i++) {
    const r = sizes[i];
    x += r + 8;
    drawAvatar(ctx, shown[i], x, avatarsY, r, images[i], i === 0);
    x += r + 8 + gap;
  }
  if (split.people.length > shown.length) {
    ctx.font = `700 30px ${sans}`;
    ctx.fillStyle = INK_2;
    ctx.textAlign = "left";
    ctx.fillText(`+${split.people.length - shown.length}`, x - gap + 10, avatarsY + 10);
  }

  // Shop, date, bill number, who paid.
  ctx.textAlign = "center";
  ctx.fillStyle = INK;
  ctx.font = `700 56px ${display}`;
  ctx.fillText(fit(ctx, split.bill.storeName || split.title, CARD_W - PAD * 2), W / 2, infoTop + 40);
  ctx.font = `500 30px ${sans}`;
  ctx.fillStyle = INK_2;
  const meta = [date, split.bill.billNumber && `Bill #${split.bill.billNumber}`].filter(Boolean).join("  ·  ");
  ctx.fillText(fit(ctx, meta, CARD_W - PAD * 2), W / 2, infoTop + 92);
  if (payer) {
    const t = `Paid by ${payer.name}`;
    ctx.font = `700 28px ${sans}`;
    const tw = ctx.measureText(t).width + 56;
    ctx.fillStyle = "#eeecff";
    ctx.beginPath();
    ctx.roundRect(W / 2 - tw / 2, infoTop + 116, tw, 52, 26);
    ctx.fill();
    ctx.fillStyle = BRAND;
    ctx.fillText(t, W / 2, infoTop + 152);
  }

  // Items.
  dashed(ctx, listTop);
  ctx.textAlign = "left";
  ctx.font = `700 26px ${sans}`;
  ctx.fillStyle = INK_3;
  ctx.fillText(`${me.name.toUpperCase()}’S ITEMS`, CARD_X + PAD, listTop + 54);
  ctx.textAlign = "right";
  ctx.fillText("AMOUNT", CARD_X + CARD_W - PAD, listTop + 54);

  const left = CARD_X + PAD;
  const right = CARD_X + CARD_W - PAD;
  if (items.length === 0) {
    ctx.textAlign = "left";
    ctx.font = `500 32px ${sans}`;
    ctx.fillStyle = INK_2;
    ctx.fillText("No items tagged yet", left, itemsTop + 50);
  }
  items.forEach((it, i) => {
    const y = itemsTop + rowY[i];
    const note = noteFor(it);
    ctx.textAlign = "right";
    ctx.font = `700 36px ${sans}`;
    ctx.fillStyle = it.amount < 0 ? "#15803d" : INK;
    const amt = formatMoney(it.amount);
    ctx.fillText(amt, right, y + 44);
    const amtW = ctx.measureText(amt).width;
    ctx.textAlign = "left";
    ctx.font = `600 34px ${sans}`;
    ctx.fillStyle = INK;
    ctx.fillText(fit(ctx, it.label, right - left - amtW - 40), left, y + 44);
    if (note) {
      ctx.font = `500 27px ${sans}`;
      ctx.fillStyle = INK_3;
      ctx.fillText(fit(ctx, note, right - left - amtW - 40), left, y + 80);
    }
  });

  // Totals.
  dashed(ctx, totalsTop);
  const billTotal = split.lines.reduce((s, l) => s + l.total, 0);
  ctx.font = `500 30px ${sans}`;
  ctx.fillStyle = INK_2;
  ctx.textAlign = "left";
  ctx.fillText("Whole bill", left, totalsTop + 64);
  ctx.textAlign = "right";
  ctx.fillText(formatMoney(billTotal), right, totalsTop + 64);

  ctx.fillStyle = "#f4f2ff";
  ctx.beginPath();
  ctx.roundRect(left - 24, totalsTop + 96, right - left + 48, 112, 28);
  ctx.fill();
  ctx.textAlign = "left";
  ctx.font = `700 34px ${sans}`;
  ctx.fillStyle = INK;
  ctx.fillText(fit(ctx, `${me.name} pays ${payer?.name ?? ""}`, 520), left + 8, totalsTop + 166);
  ctx.textAlign = "right";
  ctx.font = `800 56px ${display}`;
  ctx.fillStyle = BRAND;
  ctx.fillText(formatMoney(person.total), right - 8, totalsTop + 172);

  // Footer.
  ctx.textAlign = "center";
  ctx.font = `600 26px ${sans}`;
  ctx.fillStyle = INK_3;
  ctx.fillText("Split with Split  ·  every paisa adds up", W / 2, footerTop + 46);
  sparkle(ctx, W / 2 - 300, footerTop + 36, 10, "#ff8a3d");
  sparkle(ctx, W / 2 + 300, footerTop + 36, 10, "#ff5c93");

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't create the image."))), "image/png"));
}

export function shareFileName(split: Split, person: SplitPerson) {
  const safe = (s: string) => s.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "bill";
  return `${safe(split.bill.storeName || split.title)}-${safe(person.name)}.png`;
}
