"use client";

import { BillListIcon, CheckCircleIcon } from "@solar-icons/react/bold";
import { AltArrowRightIcon, TrashBinMinimalisticIcon } from "@solar-icons/react/linear";
import Link from "next/link";
import { personColor } from "@/lib/colors";
import { splitDate, type SplitRow } from "@/lib/history";
import type { Split } from "@/lib/types";
import { formatMoney } from "@/lib/money";
import { IconButton, IconTile, Money, StatusBadge, cx } from "./ui";

/** "29 Nov 2026 · Ravi paid", skipping the date when the title already has it. */
function metaLine(split: Split) {
  const date = splitDate(split);
  const payer = split.people.find((p) => p.id === split.payerId);
  return [date && !split.title.includes(date) && date, payer && `${payer.name} paid`].filter(Boolean).join(" · ");
}

/** Compact row for Home: tap to open. */
export function SplitRowLink({ row }: { row: SplitRow }) {
  const { split, summary, status } = row;
  return (
    <li>
      <Link
        href={`/split?id=${split.id}`}
        className="flex items-center gap-3 rounded-card border border-card-border bg-surface p-3 pr-2 shadow-card hover:border-line-strong"
      >
        <IconTile>
          <BillListIcon className="size-6" />
        </IconTile>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{split.title}</span>
          <span className="block truncate text-xs text-ink-2">{metaLine(split)}</span>
          <span className="mt-1 block">
            <StatusBadge status={status} />
          </span>
        </span>
        <Money value={summary.billTotal} className="self-start pt-0.5 text-[14px] font-bold" />
        <AltArrowRightIcon className="size-4 shrink-0 text-ink-3" aria-hidden />
      </Link>
    </li>
  );
}

/** Full card for the Splits tab: Paid / Not paid switch for each person, open and delete. */
export function SplitCard({
  row,
  onTogglePaid,
  onDelete,
}: {
  row: SplitRow;
  onTogglePaid: (personId: string) => void;
  onDelete: () => void;
}) {
  const { split, summary, status } = row;
  const debtors = summary.people.filter((p) => p.personId !== split.payerId);
  return (
    <li className="rounded-card border border-card-border bg-surface shadow-card">
      <Link href={`/split?id=${split.id}`} className="flex items-start gap-3 rounded-t-card p-4 pb-3">
        <IconTile>
          <BillListIcon className="size-6" />
        </IconTile>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{split.title}</span>
          <span className="block truncate text-xs text-ink-2">{metaLine(split)}</span>
          <span className="mt-1.5 block">
            <StatusBadge status={status} />
          </span>
        </span>
        <Money value={summary.billTotal} className="text-[15px] font-bold" />
      </Link>

      {debtors.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pb-1">
          {debtors.map((d) => {
            const p = split.people.find((x) => x.id === d.personId);
            const paid = !!split.paid[d.personId];
            return (
              <button
                key={d.personId}
                type="button"
                role="switch"
                aria-checked={paid}
                aria-label={`${p?.name} owes ${formatMoney(d.total)}: ${paid ? "paid" : "not paid"}. Tap to change.`}
                onClick={() => onTogglePaid(d.personId)}
                className={cx(
                  "inline-flex min-h-11 items-center gap-2 rounded-full pl-1.5 pr-3 text-[13px] transition-colors",
                  paid ? "bg-ok-bg text-ok" : "bg-surface-2 ring-1 ring-inset ring-line hover:ring-line-strong",
                )}
              >
                <span
                  aria-hidden
                  className="inline-flex size-7 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ background: personColor(p?.colorIndex ?? 0) }}
                >
                  {p?.name.charAt(0).toUpperCase()}
                </span>
                <span className="font-semibold">{p?.name}</span>
                <Money value={d.total} />
                {paid ? (
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <CheckCircleIcon className="size-4" aria-hidden />
                    Paid
                  </span>
                ) : (
                  <span className="font-medium text-ink-2">Not paid</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between px-2 pb-1">
        <IconButton label={`Delete ${split.title}`} className="text-ink-3 hover:text-danger" onClick={onDelete}>
          <TrashBinMinimalisticIcon className="size-5" />
        </IconButton>
        <Link href={`/split?id=${split.id}`} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-[13px] font-semibold text-brand-ink hover:bg-brand-tint">
          View details
          <AltArrowRightIcon className="size-4" aria-hidden />
        </Link>
      </div>
    </li>
  );
}
