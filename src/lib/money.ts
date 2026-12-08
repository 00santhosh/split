/**
 * Money helpers. All amounts in the app are integer paise (1 rupee = 100 paise).
 * Never store or add rupees as floating point numbers.
 */
export type Paise = number;

/** Convert a rupee value coming from outside (LLM JSON, a text field) to integer paise. */
export function toPaise(rupees: number | string | null | undefined): Paise {
  if (rupees === null || rupees === undefined || rupees === "") return 0;
  const n = typeof rupees === "string" ? Number(rupees.replace(/[₹,\s]/g, "")) : rupees;
  if (!Number.isFinite(n)) return 0;
  // Work in millionths of a rupee first so 1.005 * 100 doesn't become 100.4999…
  const micro = Math.round(Math.abs(n) * 1e6);
  const paise = Math.round(micro / 1e4);
  return n < 0 ? -paise : paise;
}

/** Parse what a person typed ("12", "12.5", "₹1,234.50", "-5") into paise, or null if invalid. */
export function parseRupeeInput(text: string): Paise | null {
  const cleaned = text.replace(/[₹,\s]/g, "").replace(/^−/, "-");
  if (!/^-?\d*(\.\d{0,2})?$/.test(cleaned) || cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  return toPaise(Number(cleaned));
}

const fmt = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,234.50 — uses a real minus sign for negatives. */
export function formatMoney(p: Paise, opts: { sign?: boolean } = {}): string {
  const abs = fmt.format(Math.abs(p) / 100);
  if (p < 0) return `−₹${abs}`;
  if (opts.sign && p > 0) return `+₹${abs}`;
  return `₹${abs}`;
}

/** Plain number for input fields: 1234.5 → "1234.50" */
export function paiseToInput(p: Paise): string {
  return (p / 100).toFixed(2);
}

/**
 * Split `total` paise into integer parts proportional to integer `weights`.
 * The parts always add up to exactly `total`.
 * Leftover paise go to the largest fractional remainders. Ties go to the earliest index counting
 * from `start`, so the result is deterministic. Callers rotate `start` per line so the odd paisa
 * doesn't always land on the same person.
 */
export function allocate(total: Paise, weights: number[], start = 0): Paise[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0) return [];
  if (sum <= 0) return weights.map(() => 0);
  if (weights.some((w) => !Number.isInteger(w) || w < 0)) {
    throw new Error("allocate() needs non-negative integer weights");
  }
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const base = weights.map((w) => Math.floor((abs * w) / sum));
  const rem = weights.map((w, i) => ({ i, r: (abs * w) % sum }));
  let left = abs - base.reduce((a, b) => a + b, 0);
  const n = weights.length;
  const order = (i: number) => (((i - start) % n) + n) % n;
  rem.sort((a, b) => b.r - a.r || order(a.i) - order(b.i));
  for (let k = 0; left > 0; k = (k + 1) % rem.length) {
    if (weights[rem[k].i] === 0) continue;
    base[rem[k].i] += 1;
    left -= 1;
  }
  return base.map((b) => b * sign);
}
