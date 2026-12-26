"use client";

import { AltArrowDownIcon, ShareIcon } from "@solar-icons/react/linear";
import { useMemo, useState } from "react";
import { UNTAGGED_COLOR, gradientCss, personColor, personGradient } from "@/lib/colors";
import { formatMoney } from "@/lib/money";
import { computeSummary, splitStatus, type PersonSummary } from "@/lib/split";
import { formatBillDate } from "@/lib/share";
import type { Split } from "@/lib/types";
import { Avatar, Button, Field, GradientCard, Money, SectionTitle, StatusBadge, art, cx, inputClass } from "../ui";
import { ShareSheet } from "./ShareSheet";

export function SummaryStep({
  split,
  update,
  onDone,
}: {
  split: Split;
  update: (fn: (s: Split) => Split) => void;
  onDone: () => void;
}) {
  const [sharing, setSharing] = useState<PersonSummary | null>(null);
  const summary = useMemo(() => computeSummary(split), [split]);
  const status = splitStatus(split, summary);
  const payer = split.people.find((p) => p.id === split.payerId);
  const debtors = summary.people.filter((p) => p.personId !== split.payerId);
  const name = (id: string) => split.people.find((p) => p.id === id)?.name ?? "";
  const person = (id: string) => split.people.find((p) => p.id === id) ?? { id, name: "", colorIndex: 0 };
  const color = (id: string) => personColor(person(id).colorIndex);
  const date = formatBillDate(split.bill.billDate);

  const allTagged = summary.untagged === 0 && summary.untaggedLineCount === 0 && summary.billTotal > 0;
  const barTotal = summary.people.reduce((s, p) => s + Math.max(0, p.total), 0) + Math.max(0, summary.untagged);

  return (
    <div className="space-y-5">
      <GradientCard tone={allTagged ? "purple" : "orange"} art={allTagged ? art.party : art.hourglass} artSize={96}>
        <p className="font-display text-[22px] font-extrabold leading-7 tracking-[-0.02em]">{allTagged ? "Bill split!" : "Almost there"}</p>
        <p className="mt-1 text-[13px] text-white/90">
          {allTagged ? `Here’s what everyone owes ${payer?.name ?? ""}.` : "Some lines aren’t tagged yet, so these totals may still change."}
        </p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold">{split.title}</p>
            <p className="text-xs text-white/85">
              {[
                date && !split.title.includes(date) && date,
                `${summary.itemLineCount} item${summary.itemLineCount === 1 ? "" : "s"}`,
                payer && `${payer.name} paid`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <Money value={summary.billTotal} className="font-display text-xl font-extrabold" />
        </div>
      </GradientCard>
      <div className="-mt-2 flex justify-end">
        <StatusBadge status={status} />
      </div>

      {summary.untagged !== 0 && (
        <div className="flex items-center justify-between gap-3 rounded-card border border-dashed border-line-strong bg-surface p-4">
          <p>
            <span className="text-[14px] font-semibold">Not tagged yet</span>
            <span className="block text-[13px] text-ink-2">
              {summary.untaggedLineCount} line{summary.untaggedLineCount === 1 ? "" : "s"}, not counted in anyone’s total
            </span>
          </p>
          <Money value={summary.untagged} className="text-lg font-semibold text-ink-2" />
        </div>
      )}

      {/* Hero: who owes the payer */}
      <ul className="space-y-3">
        {debtors.map((ps) => {
          const paid = !!split.paid[ps.personId];
          return (
            <li key={ps.personId} className="rounded-card border border-card-border bg-surface p-4 shadow-card">
              <div className="flex items-center gap-3">
                <Avatar person={person(ps.personId)} size="lg" />
                <p className="min-w-0 text-[14px] text-ink-2">
                  <span className="font-semibold text-ink">{name(ps.personId)}</span> owes {payer?.name}
                  <span
                    className={cx("money block font-display text-[30px] font-extrabold leading-9 tracking-[-0.03em]", paid ? "text-ink-3 line-through decoration-2" : "bg-clip-text text-transparent")}
                    style={paid ? undefined : { backgroundImage: gradientCss(personGradient(person(ps.personId).colorIndex)) }}
                  >
                    {formatMoney(ps.total)}
                  </span>
                </p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={paid}
                  onClick={() => update((s) => ({ ...s, paid: { ...s.paid, [ps.personId]: !paid } }))}
                  className={cx(
                    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-4 text-[14px] font-semibold transition-colors",
                    paid ? "bg-ok-bg text-ok" : "bg-surface ring-1 ring-inset ring-line-strong hover:ring-ink-3",
                  )}
                >
                  <span className={cx("inline-flex size-5 items-center justify-center rounded-full border-2", paid ? "border-ok-fill bg-ok-fill" : "border-line-strong")} aria-hidden>
                    {paid && (
                      <svg viewBox="0 0 24 24" className="size-3.5 text-white" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round"><path d="M6 12.5l4 4 8-9" /></svg>
                    )}
                  </span>
                  {paid ? "Paid" : "Not paid"}
                </button>
                <Button variant="primary" className="px-4 text-[14px]" icon={<ShareIcon className="size-[18px]" />} onClick={() => setSharing(ps)}>
                  Share bill
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {/* How the bill divides */}
      {barTotal > 0 && (
        <section aria-labelledby="bar-heading" className="rounded-card border border-card-border bg-surface p-4 shadow-card">
          <h3 id="bar-heading" className="mb-3 font-display text-base font-semibold tracking-[-0.03em]">How the bill divides</h3>
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-line" role="img" aria-label={summary.people.map((p) => `${name(p.personId)} ${formatMoney(p.total)}`).join(", ")}>
            {summary.people.map((p) =>
              p.total > 0 ? <span key={p.personId} style={{ width: `${(p.total / barTotal) * 100}%`, background: color(p.personId) }} /> : null,
            )}
            {summary.untagged > 0 && <span style={{ width: `${(summary.untagged / barTotal) * 100}%`, background: UNTAGGED_COLOR }} />}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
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
        <SectionTitle id="breakdown-heading">Breakdown</SectionTitle>
        {summary.people.map((ps) => (
          <details key={ps.personId} className="group rounded-card border border-card-border bg-surface shadow-card">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-card p-3 pr-4">
              <Avatar person={person(ps.personId)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{name(ps.personId)}</span>
                {ps.personId === split.payerId && <span className="block text-xs text-ink-2">paid the bill</span>}
              </span>
              <Money value={ps.total} className="text-[14px] font-bold" />
              <AltArrowDownIcon className="size-5 text-ink-3 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="border-t border-line px-4 pb-4 pt-2">
              <dl className="space-y-1 text-[14px]">
                <Row label="Own items" value={ps.own} />
                <Row label="Share of split items" value={ps.shared} />
                {ps.extras !== 0 && <Row label="Discounts & charges" value={ps.extras} />}
                <div className="flex justify-between border-t border-dashed border-line pt-1 font-semibold">
                  <dt>Total</dt>
                  <dd><Money value={ps.total} /></dd>
                </div>
              </dl>
              {ps.items.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-line pt-3 text-[13px]">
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

      <section className="space-y-3 rounded-card border border-card-border bg-surface p-4 shadow-card">
        <Field label="Title">
          <input className={inputClass} value={split.title} onChange={(e) => update((s) => ({ ...s, title: e.target.value }))} />
        </Field>
        <Button variant="primary" className="w-full" onClick={onDone}>
          {status === "draft" ? "Save as draft" : "Save split"}
        </Button>
        <p className="text-center text-[13px] text-ink-2">Changes save automatically. You can come back and edit any time.</p>
      </section>
      <ShareSheet split={split} person={sharing} onClose={() => setSharing(null)} />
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
    <div className="fixed inset-x-0 bottom-0 z-20 border-t-[0.5px] border-line-strong bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgb(0_0_0/0.06)] backdrop-blur">
      <div className="mx-auto flex max-w-2xl gap-5 overflow-x-auto px-5 py-3" aria-live="polite">
        {debtors.map((ps) => {
          const p = split.people.find((x) => x.id === ps.personId);
          return (
            <div key={ps.personId} className="min-w-0 shrink-0">
              <p className="flex items-center gap-1.5 text-xs text-ink-2">
                {p && <Avatar person={p} size="xs" />}
                {p?.name} owes {payer?.name}
              </p>
              <Money value={ps.total} className="font-display text-xl font-extrabold tracking-[-0.02em] text-brand-ink" />
            </div>
          );
        })}
        {summary.untagged !== 0 && (
          <div className="ml-auto shrink-0 text-right">
            <p className="text-xs text-ink-2">Untagged</p>
            <Money value={summary.untagged} className="font-display text-xl font-bold text-ink-3" />
          </div>
        )}
      </div>
    </div>
  );
}
