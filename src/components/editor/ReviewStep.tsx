"use client";

import { CheckCircleIcon, DangerTriangleIcon } from "@solar-icons/react/bold";
import { AddIcon, MinusIcon } from "@solar-icons/react/linear";
import { useMemo, useState } from "react";
import { checkBill } from "@/lib/check";
import { newId } from "@/lib/id";
import { formatMoney, paiseToInput, parseRupeeInput } from "@/lib/money";
import { formatBillDate } from "@/lib/share";
import type { Line, Split } from "@/lib/types";
import { Button, Money, ScreenHeading, cx, inputClass, useConfirm } from "../ui";
import { LineEditSheet, type EditTarget } from "./LineEditSheet";

export function ReviewStep({
  split,
  update,
  onNext,
}: {
  split: Split;
  update: (fn: (s: Split) => Split) => void;
  onNext: () => void;
}) {
  const [edit, setEdit] = useState<EditTarget>(null);
  const [totalText, setTotalText] = useState(
    split.bill.printedGrandTotal != null ? paiseToInput(split.bill.printedGrandTotal) : "",
  );
  const confirm = useConfirm();
  const check = useMemo(() => checkBill(split.lines, split.bill), [split.lines, split.bill]);
  const suspects = new Set(check.suspectLineIds);
  const items = split.lines.filter((l) => l.kind === "item");
  const totalQty = Math.round(items.reduce((s, l) => s + l.qty, 0) * 1000) / 1000;

  const saveLine = (line: Line) => {
    update((s) => {
      const exists = s.lines.some((l) => l.id === line.id);
      return { ...s, lines: exists ? s.lines.map((l) => (l.id === line.id ? line : l)) : [...s.lines, line] };
    });
    setEdit(null);
  };

  const deleteLine = async (id: string) => {
    const line = split.lines.find((l) => l.id === id);
    setEdit(null);
    const ok = await confirm({ title: "Delete this line?", message: line ? `${line.name}, ${formatMoney(line.total)}` : undefined, confirmLabel: "Delete", danger: true });
    if (ok) update((s) => ({ ...s, lines: s.lines.filter((l) => l.id !== id) }));
  };

  const setBillTotal = (text: string) => {
    setTotalText(text);
    const v = text.trim() === "" ? null : parseRupeeInput(text);
    if (v === null && text.trim() !== "") return;
    update((s) => ({ ...s, bill: { ...s.bill, printedGrandTotal: v } }));
  };

  const firstSuspect = check.suspectLineIds[0];

  return (
    <div className="space-y-4">
      <ScreenHeading title="Check the items">Tap a line to fix its name, quantity or price.</ScreenHeading>

      {/* Check banner */}
      {split.lines.length > 0 && (
        check.ok && split.bill.printedGrandTotal != null ? (
          <div role="status" className="flex items-start gap-3 rounded-card bg-ok-bg p-4 text-ok">
            <CheckCircleIcon className="size-6 shrink-0" aria-hidden />
            <p className="pt-0.5 text-[14px] font-semibold">
              Matches the bill: {items.length} items add up to <span className="money">{formatMoney(check.linesTotal)}</span>.
            </p>
          </div>
        ) : !check.ok ? (
          <div role="alert" className="rounded-card bg-warn-bg p-4">
            <div className="flex items-start gap-3">
              <DangerTriangleIcon className="size-6 shrink-0 text-warn" aria-hidden />
              <div className="space-y-1 pt-0.5">
                <p className="text-[14px] font-semibold text-warn">The scan doesn’t match the bill</p>
                <ul className="list-disc space-y-1 pl-4 text-[14px]">
                  {check.issues.map((i) => (
                    <li key={i.kind}>{i.message}</li>
                  ))}
                </ul>
                {firstSuspect && (
                  <a href={`#line-${firstSuspect}`} className="inline-flex min-h-11 items-center text-[14px] font-semibold text-brand-ink underline decoration-dashed underline-offset-4">
                    Show likely wrong lines ({check.suspectLineIds.length})
                  </a>
                )}
              </div>
            </div>
          </div>
        ) : null
      )}

      {/* Receipt */}
      <div className="overflow-hidden rounded-t-card shadow-card">
        <div className="bg-paper px-4 pb-2 pt-4">
          <div className="text-center">
            <p className="font-display text-lg font-bold tracking-[-0.02em]">{split.bill.storeName || "Bill"}</p>
            <p className="font-mono text-xs text-ink-2">
              {[formatBillDate(split.bill.billDate), split.bill.billNumber && `#${split.bill.billNumber}`].filter(Boolean).join("  ·  ") || " "}
            </p>
          </div>
          <div className="mt-3 border-t border-dashed border-line-strong" />
          {split.lines.length === 0 ? (
            <p className="py-8 text-center text-ink-2">No lines yet. Add the items from the bill below.</p>
          ) : (
            <ol className="divide-y divide-dashed divide-line">
              {split.lines.map((l, i) => {
                const bad = suspects.has(l.id);
                return (
                  <li key={l.id} id={`line-${l.id}`} className="scroll-mt-24">
                    <button
                      type="button"
                      onClick={() => setEdit({ mode: "edit", line: l })}
                      className={cx(
                        "-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-brand-tint",
                        bad && "bg-warn-bg ring-2 ring-warn/50",
                      )}
                    >
                      <span className="money w-5 shrink-0 pt-0.5 text-xs text-ink-3">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          {l.kind !== "item" && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-brand-pill px-2 py-0.5 text-[11px] font-bold text-brand-ink">
                              {l.kind === "discount" ? <MinusIcon className="size-3" aria-hidden /> : <AddIcon className="size-3" aria-hidden />}
                              {l.kind === "discount" ? "Discount" : "Charge"}
                            </span>
                          )}
                          <span className="text-[14px] font-semibold">{l.name}</span>
                        </span>
                        {l.originalName && l.originalName !== l.name && (
                          <span className="block truncate font-mono text-[11px] text-ink-3">{l.originalName}</span>
                        )}
                        {l.kind === "item" && (
                          <span className="money block text-xs text-ink-2">
                            {l.qty} × {formatMoney(l.unitPrice)}
                            {l.taxGroup ? `  ·  ${l.taxGroup}` : ""}
                          </span>
                        )}
                        {bad && <span className="mt-1 block text-sm font-medium text-warn">{check.reasons[l.id]}</span>}
                      </span>
                      <Money value={l.total} className="pt-0.5 text-[14px] font-semibold" />
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          <div className="border-t border-dashed border-line-strong pt-3">
            <div className="flex justify-between text-sm text-ink-2">
              <span>
                Items {items.length} · Qty {totalQty}
              </span>
              {split.bill.printedItemCount != null && (
                <span>
                  bill says {split.bill.printedItemCount}
                  {split.bill.printedTotalQty != null && ` · ${split.bill.printedTotalQty}`}
                </span>
              )}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="font-semibold">Lines total</span>
              <Money value={check.linesTotal} className="font-display text-lg font-bold" />
            </div>
            <label className="mt-2 flex items-center justify-between gap-3 pb-2">
              <span className="text-[14px] text-ink-2">Bill total (as printed)</span>
              <input
                className={cx(inputClass, "money w-36 text-right", check.diff ? "border-warn" : "")}
                inputMode="decimal"
                placeholder="0.00"
                value={totalText}
                onChange={(e) => setBillTotal(e.target.value)}
              />
            </label>
          </div>
        </div>
        <div className="receipt-edge" aria-hidden />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Button className="min-h-11 px-2 text-[13px]" icon={<AddIcon className="size-4" />} onClick={() => setEdit({ mode: "new", kind: "item" })}>
          Item
        </Button>
        <Button className="min-h-11 px-2 text-[13px]" icon={<MinusIcon className="size-4" />} onClick={() => setEdit({ mode: "new", kind: "discount" })}>
          Discount
        </Button>
        <Button className="min-h-11 px-2 text-[13px]" icon={<AddIcon className="size-4" />} onClick={() => setEdit({ mode: "new", kind: "charge" })}>
          Charge
        </Button>
      </div>

      <Button variant="primary" className="w-full" disabled={items.length === 0} onClick={onNext}>
        {check.ok || split.bill.printedGrandTotal == null ? "Next: tag items" : "Continue anyway: tag items"}
      </Button>

      <LineEditSheet target={edit} onClose={() => setEdit(null)} onSave={saveLine} onDelete={deleteLine} newId={newId} />
    </div>
  );
}
