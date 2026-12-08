"use client";

import { ArrowRight, CircleCheck, Minus, Plus, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { checkBill } from "@/lib/check";
import { newId } from "@/lib/id";
import { formatMoney, paiseToInput, parseRupeeInput } from "@/lib/money";
import { formatBillDate } from "@/lib/share";
import type { Line, Split } from "@/lib/types";
import { Button, Money, cx, inputClass, useConfirm } from "../ui";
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
      <div>
        <h2 className="text-xl font-semibold">Check the items</h2>
        <p className="text-ink-2">Tap a line to fix its name, quantity or price.</p>
      </div>

      {/* Check banner */}
      {split.lines.length > 0 && (
        check.ok && split.bill.printedGrandTotal != null ? (
          <div role="status" className="flex items-start gap-3 rounded-2xl bg-ok-bg p-4 text-ok">
            <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
            <p className="font-medium">
              Matches the bill: {items.length} items add up to <span className="money">{formatMoney(check.linesTotal)}</span>.
            </p>
          </div>
        ) : !check.ok ? (
          <div role="alert" className="rounded-2xl border border-warn/40 bg-warn-bg p-4">
            <div className="flex items-start gap-3">
              <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
              <div className="space-y-1">
                <p className="font-semibold text-warn">The scan doesn’t match the bill</p>
                <ul className="list-disc space-y-1 pl-4 text-[15px]">
                  {check.issues.map((i) => (
                    <li key={i.kind}>{i.message}</li>
                  ))}
                </ul>
                {firstSuspect && (
                  <a href={`#line-${firstSuspect}`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                    Show likely wrong lines ({check.suspectLineIds.length})
                  </a>
                )}
              </div>
            </div>
          </div>
        ) : null
      )}

      {/* Receipt */}
      <div className="overflow-hidden rounded-t-2xl shadow-card">
        <div className="bg-paper px-4 pb-2 pt-4">
          <div className="text-center">
            <p className="text-lg font-semibold">{split.bill.storeName || "Bill"}</p>
            <p className="money text-xs text-ink-2">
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
                        "-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-ink/5",
                        bad && "bg-warn-bg ring-2 ring-warn/50",
                      )}
                    >
                      <span className="money w-5 shrink-0 pt-0.5 text-xs text-ink-2">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          {l.kind !== "item" && (
                            <span className="inline-flex items-center rounded bg-ink/8 px-1.5 text-xs font-semibold text-ink-2">
                              {l.kind === "discount" ? <Minus className="size-3" aria-hidden /> : <Plus className="size-3" aria-hidden />}
                              {l.kind === "discount" ? "Discount" : "Charge"}
                            </span>
                          )}
                          <span className="font-medium">{l.name}</span>
                        </span>
                        {l.originalName && l.originalName !== l.name && (
                          <span className="money block truncate text-xs text-ink-2">{l.originalName}</span>
                        )}
                        {l.kind === "item" && (
                          <span className="money block text-xs text-ink-2">
                            {l.qty} × {formatMoney(l.unitPrice)}
                            {l.taxGroup ? `  ·  ${l.taxGroup}` : ""}
                          </span>
                        )}
                        {bad && <span className="mt-1 block text-sm font-medium text-warn">{check.reasons[l.id]}</span>}
                      </span>
                      <Money value={l.total} className="pt-0.5 text-[15px]" />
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
              <Money value={check.linesTotal} className="text-lg font-semibold" />
            </div>
            <label className="mt-2 flex items-center justify-between gap-3 pb-2">
              <span className="text-ink-2">Bill total (as printed)</span>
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
        <Button className="px-2 text-sm" icon={<Plus className="size-4" />} onClick={() => setEdit({ mode: "new", kind: "item" })}>
          Item
        </Button>
        <Button className="px-2 text-sm" icon={<Minus className="size-4" />} onClick={() => setEdit({ mode: "new", kind: "discount" })}>
          Discount
        </Button>
        <Button className="px-2 text-sm" icon={<Plus className="size-4" />} onClick={() => setEdit({ mode: "new", kind: "charge" })}>
          Charge
        </Button>
      </div>

      <Button variant="primary" className="w-full" disabled={items.length === 0} onClick={onNext} icon={<ArrowRight className="size-[18px]" />}>
        {check.ok || split.bill.printedGrandTotal == null ? "Next: tag items" : "Continue anyway: tag items"}
      </Button>

      <LineEditSheet target={edit} onClose={() => setEdit(null)} onSave={saveLine} onDelete={deleteLine} newId={newId} />
    </div>
  );
}
