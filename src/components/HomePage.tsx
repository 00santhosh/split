"use client";

import { CheckCircleIcon, UserIcon, WalletMoneyIcon } from "@solar-icons/react/bold";
import { AddIcon, MagnifierIcon } from "@solar-icons/react/linear";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { repo } from "@/lib/db";
import { owedByPayer, readMyName, toRows } from "@/lib/history";
import { formatMoney } from "@/lib/money";
import type { Split } from "@/lib/types";
import { HandEntryArt, ReceiptDoneArt, ScanBillArt, WalletArt } from "./illustrations";
import { SplitRowLink } from "./SplitCard";
import { Card, SectionTitle, Timeline } from "./ui";

export function HomePage() {
  // Fresh data on every visit (Next otherwise keeps the old page state alive).
  const { bfcacheId } = useRouter();
  return <Home key={bfcacheId} />;
}

function Home() {
  const router = useRouter();
  const [splits, setSplits] = useState<Split[] | null>(null);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    void repo.listSplits().then(setSplits);
    // Read after mount so the server-rendered page and the first client render agree.
    const t = setTimeout(() => setName(readMyName()), 0);
    return () => clearTimeout(t);
  }, []);

  const rows = useMemo(() => toRows(splits ?? []), [splits]);
  const owed = useMemo(() => owedByPayer(rows), [rows]);
  const recent = rows.slice(0, 3);

  return (
    <div className="min-h-dvh pb-28">
      <header className="hero rounded-b-[32px] px-5 pb-5 pt-[max(12px,env(safe-area-inset-top))] text-white">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center gap-3 py-3">
            <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-brand bg-white font-display text-lg font-extrabold text-[#4d2796]">
              {name ? name.charAt(0).toUpperCase() : <UserIcon className="size-6" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[17px] font-semibold text-white/90">Split</p>
              <p className="truncate text-[13px] text-white/70">Shared bills, sorted. Saved on this phone.</p>
            </div>
            <Link
              href="/split"
              aria-label="New split"
              className="inline-flex size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <AddIcon className="size-6" />
            </Link>
          </div>
          <form
            role="search"
            className="mt-1"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(query.trim() ? `/splits?q=${encodeURIComponent(query.trim())}` : "/splits");
            }}
          >
            <label className="flex h-14 items-center gap-2 rounded-full bg-surface-2 px-4 text-ink focus-within:ring-4 focus-within:ring-white/30">
              <MagnifierIcon className="size-6 shrink-0 text-ink-3" aria-hidden />
              <span className="sr-only">Search splits</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search splits, shops or people"
                enterKeyHint="search"
                className="min-w-0 flex-1 bg-transparent text-[16px] placeholder:text-ink-3 focus:outline-none"
              />
            </label>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-5 pt-6">
        <h1 className="text-2xl font-extrabold tracking-[-0.02em]">{name ? `Hello, ${name}!` : "Hello there!"}</h1>

        <div className="grid grid-cols-2 gap-3">
          <Link href="/split" className="flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-2xl bg-tile-1 p-3 text-center hover:brightness-[0.98]">
            <ScanBillArt size={56} />
            <span className="text-[13px] font-semibold">Scan a bill</span>
          </Link>
          <Link href="/split?mode=manual" className="flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-2xl bg-tile-2 p-3 text-center hover:brightness-[0.98]">
            <HandEntryArt size={56} />
            <span className="text-[13px] font-semibold">Type a bill in</span>
          </Link>
        </div>

        {/* Still to collect */}
        <section aria-labelledby="owed-heading" className="relative min-h-[140px] overflow-hidden rounded-card bg-brand-soft p-4 pr-28">
          {owed.length > 0 ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-pill px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-brand-ink">
                <WalletMoneyIcon className="size-4" aria-hidden />
                <span id="owed-heading">Still to collect</span>
              </span>
              <ul className="mt-2 space-y-1.5">
                {owed.map((o, i) => (
                  <li key={o.id}>
                    <p className={i === 0 ? "font-display text-[22px] font-extrabold leading-7 tracking-[-0.02em] text-brand-ink" : "font-display text-[17px] font-bold text-brand-ink"}>
                      <span className="money">{formatMoney(o.amount)}</span>
                    </p>
                    <p className="text-[13px] font-medium">
                      owed to {o.name}
                      <span className="font-normal text-ink-2"> · {o.count} split{o.count > 1 ? "s" : ""}</span>
                    </p>
                  </li>
                ))}
              </ul>
              <WalletArt size={124} className="absolute -bottom-3 -right-3" />
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-pill px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-brand-ink">
                <CheckCircleIcon className="size-4" aria-hidden />
                <span id="owed-heading">All settled</span>
              </span>
              <p className="mt-2 font-display text-[22px] font-extrabold leading-7 tracking-[-0.02em]">
                {splits === null ? "…" : "Nothing to collect"}
              </p>
              <p className="mt-1 text-[13px] text-ink-2">When someone owes you for a bill, it shows up here.</p>
              <ReceiptDoneArt size={124} className="absolute -bottom-3 -right-3" />
            </>
          )}
        </section>

        {recent.length > 0 ? (
          <section aria-labelledby="recent-heading" className="space-y-3">
            <SectionTitle
              id="recent-heading"
              right={
                <Link href="/splits" className="inline-flex min-h-11 items-center px-1 text-[14px] font-semibold text-brand-ink">
                  See all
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
                    { title: "Tap a name on each item, then send each person what they owe." },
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
