import { computeSummary, splitStatus, type SplitSummary } from "./split";
import type { Split, SplitStatus } from "./types";

export interface SplitRow {
  split: Split;
  summary: SplitSummary;
  status: SplitStatus;
}

export function toRows(splits: Split[]): SplitRow[] {
  return splits.map((split) => {
    const summary = computeSummary(split);
    return { split, summary, status: splitStatus(split, summary) };
  });
}

export interface OwedToPayer {
  id: string;
  name: string;
  amount: number;
  count: number;
}

/** "Still to collect": unpaid shares grouped by who paid the bill, largest first. */
export function owedByPayer(rows: SplitRow[]): OwedToPayer[] {
  const map = new Map<string, OwedToPayer>();
  for (const { split, summary } of rows) {
    const payer = split.people.find((p) => p.id === split.payerId);
    if (!payer) continue;
    const unpaid = summary.people
      .filter((p) => p.personId !== split.payerId && !split.paid[p.personId] && p.total > 0)
      .reduce((s, p) => s + p.total, 0);
    if (unpaid <= 0) continue;
    const cur = map.get(payer.id) ?? { id: payer.id, name: payer.name, amount: 0, count: 0 };
    cur.amount += unpaid;
    cur.count += 1;
    map.set(payer.id, cur);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

/** Search across the title, shop name and the people in a split. */
export function matchesQuery(split: Split, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [split.title, split.bill.storeName ?? "", ...split.people.map((p) => p.name)].join(" ").toLowerCase();
  return q.split(/\s+/).every((word) => hay.includes(word));
}

export function splitDate(split: Split): string {
  const iso = split.bill.billDate;
  const d = iso ? new Date(`${iso}T00:00:00`) : new Date(split.createdAt);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

const NAME_KEY = "split.myName";

export function readMyName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveMyName(name: string) {
  try {
    if (name.trim()) localStorage.setItem(NAME_KEY, name.trim());
    else localStorage.removeItem(NAME_KEY);
  } catch {
    /* private mode: ignore */
  }
}
