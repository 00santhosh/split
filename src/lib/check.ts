import { formatMoney, type Paise } from "./money";
import type { BillMeta, Line } from "./types";

export interface CheckIssue {
  kind: "total" | "count" | "qty" | "line-math";
  message: string;
}

export interface BillCheck {
  ok: boolean;
  /** Sum of all lines (items + discounts + charges). */
  linesTotal: Paise;
  /** linesTotal − printed grand total (null if the bill total is unknown). */
  diff: Paise | null;
  issues: CheckIssue[];
  /** Lines most likely to be wrong, most suspicious first. */
  suspectLineIds: string[];
  /** Why each suspect line was flagged. */
  reasons: Record<string, string>;
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}

/**
 * Check the lines against what the bill prints:
 *  - line totals must add up to the grand total
 *  - item count and total quantity must match, if printed
 *  - each line's qty × unit price should match its line total
 */
export function checkBill(lines: Line[], bill: Pick<BillMeta, "printedGrandTotal" | "printedItemCount" | "printedTotalQty">): BillCheck {
  const issues: CheckIssue[] = [];
  const reasons: Record<string, string> = {};
  const linesTotal = lines.reduce((s, l) => s + l.total, 0);
  const items = lines.filter((l) => l.kind === "item");

  // 1. Line maths: qty × unit price vs line total. Allow 1 paisa per unit of rounding.
  for (const l of items) {
    if (!l.unitPrice || !l.qty) continue;
    const expected = Math.round(l.qty * l.unitPrice);
    const tolerance = Math.max(1, Math.ceil(Math.abs(l.qty)));
    if (Math.abs(expected - l.total) > tolerance) {
      reasons[l.id] = `${l.qty} × ${formatMoney(l.unitPrice)} = ${formatMoney(expected)}, but the line says ${formatMoney(l.total)}`;
    }
  }
  const mathIds = Object.keys(reasons);
  if (mathIds.length) {
    issues.push({
      kind: "line-math",
      message: `${mathIds.length} line${mathIds.length > 1 ? "s don't" : " doesn't"} add up (quantity × price ≠ line total).`,
    });
  }

  // 2. Grand total.
  let diff: Paise | null = null;
  if (bill.printedGrandTotal !== null && bill.printedGrandTotal !== undefined) {
    diff = linesTotal - bill.printedGrandTotal;
    if (diff !== 0) {
      const dir = diff > 0 ? "more" : "less";
      issues.push({
        kind: "total",
        message: `Lines add up to ${formatMoney(linesTotal)}, which is ${formatMoney(Math.abs(diff))} ${dir} than the bill total ${formatMoney(bill.printedGrandTotal)}.`,
      });
      // A line whose value equals the gap was probably read twice (diff > 0) or is the wrong amount.
      const gap = Math.abs(diff);
      for (const l of items) {
        if (reasons[l.id]) continue;
        if (Math.abs(l.total) === gap) {
          reasons[l.id] = diff > 0 ? `Same as the extra ${formatMoney(gap)}: maybe read twice` : `Same as the missing ${formatMoney(gap)}`;
        } else if (l.unitPrice && gap % Math.abs(l.unitPrice) === 0 && gap / Math.abs(l.unitPrice) <= 3) {
          reasons[l.id] = `Gap is ${gap / Math.abs(l.unitPrice)} × this price: check the quantity`;
        }
      }
      // Duplicates next to each other are a common misread.
      for (let i = 1; i < items.length; i++) {
        const a = items[i - 1];
        const b = items[i];
        if (a.originalName === b.originalName && a.total === b.total && a.originalName && !reasons[b.id]) {
          reasons[b.id] = "Same as the line above: maybe read twice";
        }
      }
    }
  }

  // 3. Item count.
  if (bill.printedItemCount && bill.printedItemCount !== items.length) {
    issues.push({
      kind: "count",
      message: `The bill says ${bill.printedItemCount} items, but ${items.length} lines were read.`,
    });
  }

  // 4. Total quantity. Bills count loose (weighed) items either by weight or as 1, so accept both.
  if (bill.printedTotalQty) {
    const raw = round3(items.reduce((s, l) => s + l.qty, 0));
    const counted = round3(items.reduce((s, l) => s + (Number.isInteger(l.qty) ? l.qty : 1), 0));
    const printed = round3(bill.printedTotalQty);
    if (raw !== printed && counted !== printed) {
      issues.push({
        kind: "qty",
        message: `The bill says total quantity ${printed}, but the lines add up to ${counted === raw ? raw : `${counted} (or ${raw} by weight)`}.`,
      });
    }
  }

  const suspectLineIds = [
    ...mathIds,
    ...Object.keys(reasons).filter((id) => !mathIds.includes(id)),
  ];
  return { ok: issues.length === 0, linesTotal, diff, issues, suspectLineIds, reasons };
}
