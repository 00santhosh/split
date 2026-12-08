import { allocate, type Paise } from "./money";
import type { Assignment, Line, Split, SplitPerson, SplitStatus } from "./types";

export const UNTAGGED = "__untagged__";

export interface ShareItem {
  lineId: string;
  label: string;
  amount: Paise;
  kind: "own" | "shared" | "extra";
  /** e.g. "1/2", "2 of 3", "by share" */
  note?: string;
}

export interface PersonSummary {
  personId: string;
  own: Paise;
  shared: Paise;
  extras: Paise;
  total: Paise;
  items: ShareItem[];
}

export interface SplitSummary {
  /** In the order people were added. */
  people: PersonSummary[];
  byId: Record<string, PersonSummary>;
  /** Money not tagged to anyone yet (includes its share of discounts/charges). */
  untagged: Paise;
  untaggedLineCount: number;
  itemLineCount: number;
  /** Sum of every line: always equals sum of people totals + untagged. */
  billTotal: Paise;
}

interface Portion {
  to: string; // personId or UNTAGGED
  amount: Paise;
  kind: "own" | "shared";
  note?: string;
}

function isWholeNumber(n: number) {
  return Number.isInteger(n) && n > 0;
}

/** Units left over (not given to a person) in a units assignment. */
export function leftoverUnits(line: Line): number {
  if (line.assignment.type !== "units") return 0;
  const used = Object.values(line.assignment.units).reduce((a, b) => a + b, 0);
  return Math.max(0, line.qty - used);
}

function portionsFor(line: Line, people: SplitPerson[], rot = 0): Portion[] {
  const ids = new Set(people.map((p) => p.id));
  const a: Assignment = line.assignment;
  const untagged: Portion[] = [{ to: UNTAGGED, amount: line.total, kind: "own" }];

  switch (a.type) {
    case "none":
    case "proportional":
      return untagged;
    case "person":
      return ids.has(a.personId) ? [{ to: a.personId, amount: line.total, kind: "own" }] : untagged;
    case "split": {
      // Keep the order people were added in, so leftover paise are deterministic.
      const sharers = people.filter((p) => a.personIds.includes(p.id)).map((p) => p.id);
      if (sharers.length === 0) return untagged;
      if (sharers.length === 1) return [{ to: sharers[0], amount: line.total, kind: "own" }];
      const parts = allocate(line.total, sharers.map(() => 1), rot);
      return sharers.map((id, i) => ({ to: id, amount: parts[i], kind: "shared", note: `1/${sharers.length}` }));
    }
    case "units": {
      if (!isWholeNumber(line.qty)) return untagged;
      const holders = people.filter((p) => (a.units[p.id] ?? 0) > 0);
      const unitCounts = holders.map((p) => a.units[p.id]);
      const used = unitCounts.reduce((x, y) => x + y, 0);
      const qty = Math.max(line.qty, used);
      const left = qty - used;
      const parts = allocate(line.total, [...unitCounts, left]);
      const out: Portion[] = holders.map((p, i) => ({
        to: p.id,
        amount: parts[i],
        kind: "own",
        note: `${unitCounts[i]} of ${qty}`,
      }));
      const leftAmount = parts[parts.length - 1];
      if (left > 0) {
        const sharers = people.filter((p) => a.sharedWith.includes(p.id)).map((p) => p.id);
        if (sharers.length === 0) {
          out.push({ to: UNTAGGED, amount: leftAmount, kind: "own" });
        } else {
          const sp = allocate(leftAmount, sharers.map(() => 1), rot);
          sharers.forEach((id, i) =>
            out.push({
              to: id,
              amount: sp[i],
              kind: sharers.length > 1 ? "shared" : "own",
              note: `${left} shared${sharers.length > 1 ? `, 1/${sharers.length}` : ""}`,
            }),
          );
        }
      }
      return out;
    }
  }
}

/** True if this item line still has money nobody is tagged for. */
export function isLineUntagged(line: Line, people: SplitPerson[]): boolean {
  if (line.assignment.type === "proportional") return false;
  return portionsFor(line, people).some((p) => p.to === UNTAGGED && p.amount !== 0) ||
    (line.assignment.type === "none");
}

export function computeSummary(split: Pick<Split, "people" | "lines">): SplitSummary {
  const { people, lines } = split;
  const byId: Record<string, PersonSummary> = {};
  for (const p of people) {
    byId[p.id] = { personId: p.id, own: 0, shared: 0, extras: 0, total: 0, items: [] };
  }
  let untagged = 0;
  let untaggedLineCount = 0;
  let itemLineCount = 0;
  const itemTotals: Record<string, Paise> = Object.fromEntries(people.map((p) => [p.id, 0]));
  let untaggedItems = 0;

  const add = (to: string, amount: Paise, item: ShareItem) => {
    if (to === UNTAGGED) {
      untagged += amount;
      return;
    }
    const ps = byId[to];
    if (item.kind === "own") ps.own += amount;
    else if (item.kind === "shared") ps.shared += amount;
    else ps.extras += amount;
    ps.total += amount;
    ps.items.push(item);
  };

  // Pass 1: every line that is not spread proportionally.
  lines.forEach((line, lineIndex) => {
    if (line.kind === "item") itemLineCount++;
    if (line.assignment.type === "proportional") return;
    if (isLineUntagged(line, people)) untaggedLineCount++;
    // Rotate who gets an odd paisa line by line so it evens out across the bill.
    for (const portion of portionsFor(line, people, lineIndex)) {
      const kind = line.kind === "item" ? portion.kind : "extra";
      add(portion.to, portion.amount, { lineId: line.id, label: line.name, amount: portion.amount, kind, note: portion.note });
      if (line.kind === "item") {
        if (portion.to === UNTAGGED) untaggedItems += portion.amount;
        else itemTotals[portion.to] += portion.amount;
      }
    }
  });

  // Pass 2: discounts / charges spread in proportion to what each person bought.
  // The untagged part keeps its share too, so nobody is charged for items not yet tagged.
  const weights = [...people.map((p) => Math.max(0, itemTotals[p.id])), Math.max(0, untaggedItems)];
  for (const line of lines) {
    if (line.assignment.type !== "proportional") continue;
    const parts = allocate(line.total, weights);
    if (weights.every((w) => w === 0)) {
      untagged += line.total;
      continue;
    }
    people.forEach((p, i) => {
      if (parts[i] !== 0) {
        add(p.id, parts[i], { lineId: line.id, label: line.name, amount: parts[i], kind: "extra", note: "by share" });
      }
    });
    untagged += parts[parts.length - 1];
  }

  const billTotal = lines.reduce((s, l) => s + l.total, 0);
  return {
    people: people.map((p) => byId[p.id]),
    byId,
    untagged,
    untaggedLineCount,
    itemLineCount,
    billTotal,
  };
}

export function splitStatus(split: Split, summary = computeSummary(split)): SplitStatus {
  if (split.lines.length === 0 || summary.untaggedLineCount > 0 || summary.untagged !== 0) return "draft";
  const debtors = split.people.filter((p) => p.id !== split.payerId);
  return debtors.every((p) => split.paid[p.id]) ? "settled" : "waiting";
}

/** Tag every untagged line (and untagged leftover units) as an equal split between everyone. */
export function splitAllUntagged(lines: Line[], people: SplitPerson[]): Line[] {
  const all = people.map((p) => p.id);
  return lines.map((l) => {
    if (l.assignment.type === "proportional") return l;
    if (l.assignment.type === "units" && leftoverUnits(l) > 0 && l.assignment.sharedWith.length === 0) {
      return { ...l, assignment: { ...l.assignment, sharedWith: all } };
    }
    if (isLineUntagged(l, people)) return { ...l, assignment: { type: "split", personIds: all } };
    return l;
  });
}

export function defaultAssignment(kind: Line["kind"]): Assignment {
  return kind === "item" ? { type: "none" } : { type: "proportional" };
}

export function resetAssignments(lines: Line[]): Line[] {
  return lines.map((l) => ({ ...l, assignment: defaultAssignment(l.kind) }));
}
