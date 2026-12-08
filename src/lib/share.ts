import { formatMoney } from "./money";
import type { PersonSummary } from "./split";
import type { Split } from "./types";

export function formatBillDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function defaultTitle(storeName?: string | null, billDate?: string | null): string {
  const date = formatBillDate(billDate) || new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  return storeName ? `${storeName} · ${date}` : `Bill · ${date}`;
}

/** Short WhatsApp-ready message for one person. */
export function shareText(split: Split, ps: PersonSummary): string {
  const person = split.people.find((p) => p.id === ps.personId);
  const payer = split.people.find((p) => p.id === split.payerId);
  const own = ps.items.filter((i) => i.kind === "own");
  const shared = ps.items.filter((i) => i.kind === "shared");
  const extras = ps.items.filter((i) => i.kind === "extra");
  const line = (label: string, amount: number, note?: string) =>
    `• ${label}${note ? ` (${note})` : ""}: ${formatMoney(amount)}`;

  const out: string[] = [`*${split.title}*`, `Hi ${person?.name ?? ""}, here's your share:`];
  if (own.length) {
    out.push("", "_Your items_");
    own.forEach((i) => out.push(line(i.label, i.amount, i.note)));
  }
  if (shared.length) {
    out.push("", "_Your share of split items_");
    shared.forEach((i) => out.push(line(i.label, i.amount, i.note)));
  }
  if (extras.length) {
    out.push("", "_Discounts & charges_");
    extras.forEach((i) => out.push(line(i.label, i.amount, i.note)));
  }
  out.push("", `*Total to pay ${payer?.name ?? ""}: ${formatMoney(ps.total)}*`);
  return out.join("\n");
}
