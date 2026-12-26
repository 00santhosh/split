"use client";

import { AddIcon, AltArrowRightIcon, MagnifierIcon } from "@solar-icons/react/linear";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { repo } from "@/lib/db";
import { owedByPayer, readMyName, toRows, type SplitRow } from "@/lib/history";
import { formatMoney } from "@/lib/money";
import type { Split } from "@/lib/types";
import { SplitRowLink } from "./SplitCard";
import { Art3D, Card, GradientCard, SectionTitle, Timeline, art, cx } from "./ui";

export function HomePage() {
  // Fresh data on every visit (Next otherwise keeps the old page state alive).
  const { bfcacheId } = useRouter();
  return <Home key={bfcacheId} />;
}

/** How many people have paid back, across bills that are waiting or settled. */
function paidBack(rows: SplitRow[]) {
  let paid = 0;
  let total = 0;
  for (const { split, summary, status } of rows) {
    if (status === "draft") continue;
    for (const p of summary.people) {
      if (p.personId === split.payerId || p.total <= 0) continue;
      total += 1;
      if (split.paid[p.personId]) paid += 1;
    }
  }
  return { paid, total };
}

const glassBtn =
  "inline-flex size-11 items-center justify-center rounded-full bg-white/15 ring-1 ring-inset ring-white/35 backdrop-blur hover:bg-white/25";

function Home() {
  const [splits, setSplits] = useState<Split[] | null>(null);
  const [name, setName] = useState("");

  useEffect(() => {
    void repo.listSplits().then(setSplits);
    // Read after mount so the server-rendered page and the first client render agree.
    const t = setTimeout(() => setName(readMyName()), 0);
    return () => clearTimeout(t);
  }, []);

  const rows = useMemo(() => toRows(splits ?? []), [splits]);
  const owed = useMemo(() => owedByPayer(rows), [rows]);
  const progress = useMemo(() => paidBack(rows), [rows]);
  const owedTotal = owed.reduce((s, o) => s + o.amount, 0);
  const recent = rows.slice(0, 3);
  const pct = progress.total ? Math.round((progress.paid / progress.total) * 100) : 0;

  const bubble =
    splits === null
      ? "…"
      : owed.length > 0
        ? `${owed.length === 1 ? "1 person is" : `${owed.length} people are`} waiting to be paid back.`
        : "Got a bill? Snap it and I’ll check every line.";

  return (
    <div className="min-h-dvh pb-28">
      <header className="hero px-5 pb-24 pt-[max(12px,env(safe-area-inset-top))] text-white">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-white/85">Split · shared bills, sorted</p>
              <h1 className="truncate font-display text-[26px] font-extrabold leading-8 tracking-[-0.02em]">
                {name ? `Hey, ${name}` : "Hey there"}
              </h1>
            </div>
            <Link href="/splits" aria-label="Search splits" className={glassBtn}>
              <MagnifierIcon className="size-6" />
            </Link>
            <Link href="/split" aria-label="New split" className={glassBtn}>
              <AddIcon className="size-6" />
            </Link>
          </div>

          {/* Mascot with a speech bubble */}
          <div className="mt-2 flex items-end justify-between gap-3">
            <p
              className="relative mb-6 max-w-[230px] rounded-[20px] rounded-br-md bg-white px-4 py-3 text-[14px] font-medium leading-5 text-[#16151f] shadow-pop"
              aria-live="polite"
            >
              {bubble}
            </p>
            <Art3D src={art.receipt} size={112} className="animate-float drop-shadow-[0_14px_18px_rgb(40_20_120/0.35)]" />
          </div>
        </div>
      </header>

      <main className="relative mx-auto -mt-20 max-w-2xl space-y-5 px-5">
        {/* Start a split */}
        <div className="grid grid-cols-2 gap-3">
          <ActionCard href="/split" title="Scan a bill" text="Photo or screenshot" src={art.camera} tint="bg-blue-soft" />
          <ActionCard href="/split?mode=manual" title="Type it in" text="No photo needed" src={art.memo} tint="bg-orange-soft" />
        </div>

        {/* Still to collect / all settled */}
        {owed.length > 0 ? (
          <GradientCard tone="purple" art={art.moneybag} artSize={104} role="region">
            <span className="inline-flex rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide">Still to collect</span>
            <p className="money mt-2 font-display text-[30px] font-extrabold leading-9 tracking-[-0.02em]">{formatMoney(owedTotal)}</p>
            <ul className="mt-0.5 space-y-0.5 text-[13px] text-white/90">
              {owed.slice(0, 3).map((o) => (
                <li key={o.id}>
                  <span className="money font-semibold text-white">{formatMoney(o.amount)}</span> owed to {o.name}
                  <span className="text-white/80"> · {o.count} split{o.count > 1 ? "s" : ""}</span>
                </li>
              ))}
            </ul>
            {progress.total > 0 && (
              <div className="mt-3">
                <div
                  className="h-2 overflow-hidden rounded-full bg-white/25"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={progress.total}
                  aria-valuenow={progress.paid}
                  aria-label="People who have paid back"
                >
                  <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1.5 text-xs font-medium text-white/90">
                  {progress.paid} of {progress.total} paid back
                </p>
              </div>
            )}
          </GradientCard>
        ) : (
          <GradientCard tone="green" art={art.check} artSize={96} role="region">
            <span className="inline-flex rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide">All settled</span>
            <p className="mt-2 font-display text-[22px] font-extrabold leading-7 tracking-[-0.02em]">
              {splits === null ? "…" : "Nothing to collect"}
            </p>
            <p className="mt-1 text-[13px] text-white/90">When someone owes you for a bill, it shows up here.</p>
          </GradientCard>
        )}

        {recent.length > 0 ? (
          <section aria-labelledby="recent-heading" className="space-y-3">
            <SectionTitle
              id="recent-heading"
              right={
                <Link href="/splits" className="inline-flex min-h-11 items-center gap-0.5 px-1 text-[14px] font-semibold text-brand-ink">
                  See all
                  <AltArrowRightIcon className="size-4" aria-hidden />
                </Link>
              }
            >
              Recent splits
            </SectionTitle>
            <ul className="space-y-2.5">
              {recent.map((r) => (
                <SplitRowLink key={r.split.id} row={r} />
              ))}
            </ul>
          </section>
        ) : (
          splits !== null && (
            <Card as="section" className="p-4">
              <SectionTitle>How it works</SectionTitle>
              <div className="mt-4">
                <Timeline
                  numbered
                  steps={[
                    { title: "Pick who shared the bill and who paid it." },
                    { title: "Snap the bill. Every line is read and checked against the printed total." },
                    { title: "Tap a name on each item, then send each person their own bill." },
                  ]}
                />
              </div>
            </Card>
          )
        )}
      </main>
    </div>
  );
}

function ActionCard({ href, title, text, src, tint }: { href: string; title: string; text: string; src: string; tint: string }) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-3 rounded-card border border-card-border bg-surface p-4 shadow-card transition-transform hover:-translate-y-0.5 active:scale-[0.98]"
    >
      <span aria-hidden className={cx("inline-flex size-14 items-center justify-center rounded-2xl", tint)}>
        <Art3D src={src} size={42} className="transition-transform group-hover:scale-110" />
      </span>
      <span>
        <span className="block text-[15px] font-bold">{title}</span>
        <span className="block text-xs text-ink-2">{text}</span>
      </span>
    </Link>
  );
}
