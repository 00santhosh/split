"use client";

import { Check, ChevronDown, Copy, Send } from "lucide-react";
import { useMemo } from "react";
import { UNTAGGED_COLOR, personColor } from "@/lib/colors";
import { formatMoney } from "@/lib/money";
import { computeSummary, splitStatus, type PersonSummary } from "@/lib/split";
import { shareText } from "@/lib/share";
import type { Split } from "@/lib/types";
import { Button, Field, Money, StatusBadge, cx, inputClass, useToast } from "../ui";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers / http: fall back to a hidden textarea.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export function SummaryStep({
  split,
  update,
  onDone,
}: {
  split: Split;
  update: (fn: (s: Split) => Split) => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const summary = useMemo(() => computeSummary(split), [split]);
  const status = splitStatus(split, summary);
  const payer = split.people.find((p) => p.id === split.payerId);
  const debtors = summary.people.filter((p) => p.personId !== split.payerId);
  const name = (id: string) => split.people.find((p) => p.id === id)?.name ?? "";
  const color = (id: string) => personColor(split.people.find((p) => p.id === id)?.colorIndex ?? 0);

  const copy = async (ps: PersonSummary) => {
    const ok = await copyText(shareText(split, ps));
    toast(ok ? `Copied ${name(ps.personId)}'s summary` : "Couldn't copy. Long-press to copy instead.");
  };

  const whatsapp = (ps: PersonSummary) => {
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText(split, ps))}`, "_blank", "noopener");
  };

  const barTotal = summary.people.reduce((s, p) => s + Math.max(0, p.total), 0) + Math.max(0, summary.untagged);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Summary</h2>
          <p className="text-ink-2">
            Bill total <Money value={summary.billTotal} />
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      {summary.untagged !== 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line-strong bg-surface p-4">
          <p>
            <span className="font-medium">Not tagged yet</span>
            <span className="block text-sm text-ink-2">
              {summary.untaggedLineCount} line{summary.untaggedLineCount === 1 ? "" : "s"}, not counted in anyone’s total
            </span>
          </p>
          <Money value={summary.untagged} className="text-lg text-ink-2" />
        </div>
      )}

      {/* Hero: who owes the payer */}
      <ul className="space-y-3">
        {debtors.map((ps) => {
          const paid = !!split.paid[ps.personId];
          return (
            <li key={ps.personId} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              <div className="h-1.5" style={{ background: color(ps.personId) }} aria-hidden />
              <div className="p-4">
                <p className="text-ink-2">
                  <span className="font-semibold text-ink">{name(ps.personId)}</span> owes {payer?.name}
                </p>
                <p className={cx("money mt-1 text-4xl font-semibold tracking-tight", paid && "text-ink-2 line-through decoration-2")}>
                  {formatMoney(ps.total)}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={paid}
                    onClick={() => update((s) => ({ ...s, paid: { ...s.paid, [ps.personId]: !paid } }))}
                    className={cx(
                      "inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 font-medium",
                      paid ? "border-transparent bg-ok-bg text-ok" : "border-line-strong bg-surface hover:border-ink",
                    )}
                  >
                    <span className={cx("inline-flex size-5 items-center justify-center rounded-md border-2", paid ? "border-ok bg-ok" : "border-line-strong")} aria-hidden>
                      {paid && <Check className="size-3.5 text-surface" strokeWidth={3} />}
                    </span>
                    {paid ? "Paid" : "Not paid"}
                  </button>
                  <Button icon={<Copy className="size-[18px]" />} onClick={() => copy(ps)}>
                    Copy
                  </Button>
                  <Button icon={<Send className="size-[18px]" />} onClick={() => whatsapp(ps)}>
                    WhatsApp
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* How the bill divides */}
      {barTotal > 0 && (
        <section aria-labelledby="bar-heading" className="rounded-2xl border border-line bg-surface p-4">
          <h3 id="bar-heading" className="mb-3 font-semibold">How the bill divides</h3>
          <div className="flex h-4 overflow-hidden rounded-full bg-line" role="img" aria-label={summary.people.map((p) => `${name(p.personId)} ${formatMoney(p.total)}`).join(", ")}>
            {summary.people.map((p) =>
              p.total > 0 ? <span key={p.personId} style={{ width: `${(p.total / barTotal) * 100}%`, background: color(p.personId) }} /> : null,
            )}
            {summary.untagged > 0 && <span style={{ width: `${(summary.untagged / barTotal) * 100}%`, background: UNTAGGED_COLOR }} />}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {summary.people.map((p) => (
              <li key={p.personId} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: color(p.personId) }} aria-hidden />
                {name(p.personId)} <span className="text-ink-2">{barTotal ? Math.round((Math.max(0, p.total) / barTotal) * 100) : 0}%</span>
              </li>
            ))}
            {summary.untagged > 0 && (
              <li className="flex items-center gap-1.5 text-ink-2">
                <span className="size-2.5 rounded-full" style={{ background: UNTAGGED_COLOR }} aria-hidden />
                Untagged
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Breakdown per person */}
      <section aria-labelledby="breakdown-heading" className="space-y-2">
        <h3 id="breakdown-heading" className="font-semibold">Breakdown</h3>
        {summary.people.map((ps) => (
          <details key={ps.personId} className="group rounded-2xl border border-line bg-surface">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 p-4">
              <span className="size-3 shrink-0 rounded-full" style={{ background: color(ps.personId) }} aria-hidden />
              <span className="flex-1 font-medium">
                {name(ps.personId)}
                {ps.personId === split.payerId && <span className="ml-2 text-sm font-normal text-ink-2">paid the bill</span>}
              </span>
              <Money value={ps.total} className="font-semibold" />
              <ChevronDown className="size-4 text-ink-2 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="border-t border-line px-4 pb-4 pt-2">
              <dl className="space-y-1 text-[15px]">
                <Row label="Own items" value={ps.own} />
                <Row label="Share of split items" value={ps.shared} />
                {ps.extras !== 0 && <Row label="Discounts & charges" value={ps.extras} />}
                <div className="flex justify-between border-t border-dashed border-line pt-1 font-semibold">
                  <dt>Total</dt>
                  <dd><Money value={ps.total} /></dd>
                </div>
              </dl>
              {ps.items.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                  {ps.items.map((it, i) => (
                    <li key={`${it.lineId}-${i}`} className="flex justify-between gap-3">
                      <span className="min-w-0">
                        {it.label}
                        {it.note && <span className="text-ink-2"> · {it.note}</span>}
                      </span>
                      <Money value={it.amount} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </details>
        ))}
      </section>

      <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
        <Field label="Title">
          <input className={inputClass} value={split.title} onChange={(e) => update((s) => ({ ...s, title: e.target.value }))} />
        </Field>
        <Button variant="primary" className="w-full" onClick={onDone}>
          {status === "draft" ? "Save as draft" : "Save split"}
        </Button>
        <p className="text-center text-sm text-ink-2">Changes save automatically. You can come back and edit any time.</p>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-2">{label}</dt>
      <dd><Money value={value} /></dd>
    </div>
  );
}

/** Sticky bottom bar: the live "X owes payer ₹amount", always visible while tagging. */
export function OwesBar({ split }: { split: Split }) {
  const summary = useMemo(() => computeSummary(split), [split]);
  const payer = split.people.find((p) => p.id === split.payerId);
  const debtors = summary.people.filter((p) => p.personId !== split.payerId);
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-2xl gap-4 overflow-x-auto px-4 py-2.5" aria-live="polite">
        {debtors.map((ps) => {
          const p = split.people.find((x) => x.id === ps.personId);
          return (
            <div key={ps.personId} className="min-w-0 shrink-0">
              <p className="flex items-center gap-1.5 text-xs text-ink-2">
                <span className="size-2 rounded-full" style={{ background: personColor(p?.colorIndex ?? 0) }} aria-hidden />
                {p?.name} owes {payer?.name}
              </p>
              <Money value={ps.total} className="text-xl font-semibold" />
            </div>
          );
        })}
        {summary.untagged !== 0 && (
          <div className="ml-auto shrink-0 text-right">
            <p className="text-xs text-ink-2">Untagged</p>
            <Money value={summary.untagged} className="text-xl text-ink-2" />
          </div>
        )}
      </div>
    </div>
  );
}
