"use client";

import { CloseCircleIcon, MagnifierIcon } from "@solar-icons/react/linear";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { repo } from "@/lib/db";
import { matchesQuery, toRows } from "@/lib/history";
import type { Split, SplitStatus } from "@/lib/types";
import { SplitCard } from "./SplitCard";
import { AppProviders, Art3D, TitleBar, art, buttonClass, cx, useConfirm, useToast } from "./ui";

export function SplitsPage() {
  const { bfcacheId } = useRouter();
  return (
    <AppProviders>
      <Splits key={bfcacheId} />
    </AppProviders>
  );
}

type Filter = "all" | SplitStatus;
const FILTER_LABEL: Record<Filter, string> = { all: "All", draft: "Drafts", waiting: "Waiting", settled: "Settled" };

function Splits() {
  const params = useSearchParams();
  const [splits, setSplits] = useState<Split[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const confirm = useConfirm();
  const toast = useToast();

  useEffect(() => {
    void repo.listSplits().then(setSplits);
  }, []);

  const rows = useMemo(() => toRows(splits ?? []), [splits]);
  const searched = rows.filter((r) => matchesQuery(r.split, query));
  const visible = searched.filter((r) => filter === "all" || r.status === filter);

  const togglePaid = async (split: Split, personId: string) => {
    const next = { ...split, paid: { ...split.paid, [personId]: !split.paid[personId] }, updatedAt: split.updatedAt };
    await repo.saveSplit(next);
    setSplits((list) => (list ?? []).map((s) => (s.id === split.id ? next : s)));
  };

  const remove = async (split: Split) => {
    const ok = await confirm({
      title: "Delete this split?",
      message: `"${split.title}" and its bill photos will be deleted from this phone. This can't be undone.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    await repo.deleteSplit(split.id);
    setSplits((list) => (list ?? []).filter((s) => s.id !== split.id));
    toast("Split deleted");
  };

  return (
    <div className="min-h-dvh pb-28">
      <header className="sticky top-0 z-30 bg-bg/95 px-5 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto max-w-2xl">
          <TitleBar title="Your splits" />
          {rows.length > 0 && (
            <>
              <label className="flex h-12 items-center gap-2 rounded-full border border-line bg-surface px-4 shadow-xs focus-within:border-brand-2 focus-within:ring-4 focus-within:ring-brand-tint-2">
                <MagnifierIcon className="size-5 shrink-0 text-ink-3" aria-hidden />
                <span className="sr-only">Search splits</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search…"
                  enterKeyHint="search"
                  className="min-w-0 flex-1 bg-transparent text-[16px] placeholder:text-ink-3 focus:outline-none"
                />
                {query && (
                  <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="-mr-2 inline-flex size-10 items-center justify-center rounded-full text-ink-3 hover:text-ink">
                    <CloseCircleIcon className="size-5" />
                  </button>
                )}
              </label>
              <div className="-mx-5 overflow-x-auto px-5 py-3">
                <div className="flex min-w-max gap-2" role="group" aria-label="Filter by status">
                  {(Object.keys(FILTER_LABEL) as Filter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={filter === f}
                      onClick={() => setFilter(f)}
                      className={cx(
                        "min-h-11 rounded-full px-4 text-[13px] font-semibold transition-colors",
                        filter === f ? "bg-brand text-white" : "border border-line bg-surface text-ink-2 hover:text-ink",
                      )}
                    >
                      {FILTER_LABEL[f]}
                      <span className="money ml-1.5 opacity-75">
                        {f === "all" ? searched.length : searched.filter((r) => r.status === f).length}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 pt-1">
        {splits !== null && rows.length === 0 && (
          <div className="flex flex-col items-center px-4 pt-6 text-center">
            <Art3D src={art.receipt} size={128} className="animate-float" />
            <h2 className="mt-4 font-display text-2xl font-bold tracking-[-0.03em]">No splits yet</h2>
            <p className="mt-2 text-[14px] text-ink-2">Start one, snap the bill, and tag who had what. Saved splits show up here.</p>
            <Link href="/split" className={buttonClass("primary", "mt-6 w-full max-w-xs")}>
              New split
            </Link>
          </div>
        )}

        {rows.length > 0 && visible.length === 0 && (
          <p className="py-10 text-center text-ink-2">No splits match{query ? ` “${query}”` : ""}.</p>
        )}

        <ul className="space-y-3">
          {visible.map((row) => (
            <SplitCard key={row.split.id} row={row} onTogglePaid={(pid) => togglePaid(row.split, pid)} onDelete={() => remove(row.split)} />
          ))}
        </ul>
      </main>
    </div>
  );
}
