"use client";

import { AltArrowDownIcon, ChatRoundDotsIcon, CopyIcon } from "@solar-icons/react/linear";
import { useMemo } from "react";
import { UNTAGGED_COLOR, personColor } from "@/lib/colors";
import { formatMoney } from "@/lib/money";
import { computeSummary, splitStatus, type PersonSummary } from "@/lib/split";
import { formatBillDate, shareText } from "@/lib/share";
import type { Split } from "@/lib/types";
import { ReceiptDoneArt } from "../illustrations";
import { Avatar, Button, Field, Money, SectionTitle, StatusBadge, cx, inputClass, useToast } from "../ui";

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

  const allTagged = summary.untagged === 0 && summary.untaggedLineCount === 0 && summary.billTotal > 0;
  const barTotal = summary.people.reduce((s, p) => s + Math.max(0, p.total), 0) + Math.max(0, summary.untagged);

  return (
    <div className="space-y-5">
      {allTagged ? (
        <div className="flex flex-col items-center text-center">
          <ReceiptDoneArt size={140} />
          <h2 className="mt-2 font-display text-2xl font-bold tracking-[-0.03em]">Bill split!</h2>
          <p className="mt-1 text-[14px] text-ink-2">Here’s what everyone owes {payer?.name}.</p>
        </div>
      ) : (
        <div>
          <h2 className="font-display text-2xl font-semibold leading-8 tracking-[-0.04em]">Summary</h2>
          <p className="mt-1 text-[14px] text-ink-2">Some lines aren’t tagged yet, so these totals may still change.</p>
        </div>
      )}

      <div className="flex items-start justify-between gap-3 rounded-card border border-card-border bg-tile-1 p-4">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold">{split.title}</p>
          <p className="text-xs text-ink-2">
            {[
              !split.title.includes(formatBillDate(split.bill.billDate)) && formatBillDate(split.bill.billDate),
              `${summary.itemLineCount} item${summary.itemLineCount === 1 ? "" : "s"}`,
              payer && `${payer.name} paid`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="mt-2">
            <StatusBadge status={status} />
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-ink-2">Bill total</p>
          <Money value={summary.billTotal} className="font-display text-lg font-bold" />
        </div>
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
              <div>
                <p className="flex items-center gap-2 text-[14px] text-ink-2">
                  <Avatar name={name(ps.personId)} color={color(ps.personId)} size="sm" />
                  <span>
                    <span className="font-semibold text-ink">{name(ps.personId)}</span> owes {payer?.name}
                  </span>
                </p>
                <p className={cx("money mt-2 font-display text-[34px] font-extrabold leading-10 tracking-[-0.03em]", paid ? "text-ink-3 line-through decoration-2" : "text-brand-ink")}>
                  {formatMoney(ps.total)}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={paid}
                    onClick={() => update((s) => ({ ...s, paid: { ...s.paid, [ps.personId]: !paid } }))}
                    className={cx(
                      "col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition-colors",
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
                  <Button className="min-h-11 px-4 text-[14px]" icon={<CopyIcon className="size-[18px]" />} onClick={() => copy(ps)}>
                    Copy
                  </Button>
                  <Button className="min-h-11 px-4 text-[14px]" icon={<ChatRoundDotsIcon className="size-[18px]" />} onClick={() => whatsapp(ps)}>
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
              <Avatar name={name(ps.personId)} color={color(ps.personId)} />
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
                <span className="size-2 rounded-full" style={{ background: personColor(p?.colorIndex ?? 0) }} aria-hidden />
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
