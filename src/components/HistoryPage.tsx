"use client";

import { Download, KeyRound, Plus, ReceiptIndianRupee, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { personColor } from "@/lib/colors";
import { repo, type BackupFile } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { getPasscode, setPasscode } from "@/lib/scan-client";
import { formatBillDate } from "@/lib/share";
import { computeSummary, splitStatus } from "@/lib/split";
import type { Split, SplitStatus } from "@/lib/types";
import { AppProviders, Button, Field, IconButton, Money, Sheet, StatusBadge, cx, inputClass, useConfirm, useToast } from "./ui";

export function HistoryPage() {
  // Fresh list on every visit (Next otherwise keeps the old page state alive).
  const { bfcacheId } = useRouter();
  return (
    <AppProviders>
      <History key={bfcacheId} />
    </AppProviders>
  );
}

type Filter = "all" | SplitStatus;

function History() {
  const [splits, setSplits] = useState<Split[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [passOpen, setPassOpen] = useState(false);
  const [pass, setPass] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();
  const toast = useToast();

  const load = () => repo.listSplits().then(setSplits);
  useEffect(() => {
    void load();
  }, []);

  const rows = useMemo(
    () =>
      (splits ?? []).map((s) => {
        const summary = computeSummary(s);
        return { split: s, summary, status: splitStatus(s, summary) };
      }),
    [splits],
  );

  // "Still to collect": unpaid shares grouped by who paid the bill.
  const owedByPayer = useMemo(() => {
    const map = new Map<string, { name: string; amount: number; count: number }>();
    for (const { split, summary } of rows) {
      const payer = split.people.find((p) => p.id === split.payerId);
      if (!payer) continue;
      const unpaid = summary.people
        .filter((p) => p.personId !== split.payerId && !split.paid[p.personId] && p.total > 0)
        .reduce((s, p) => s + p.total, 0);
      if (unpaid <= 0) continue;
      const cur = map.get(payer.id) ?? { name: payer.name, amount: 0, count: 0 };
      cur.amount += unpaid;
      cur.count += 1;
      map.set(payer.id, cur);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  }, [rows]);

  const visible = rows.filter((r) => filter === "all" || r.status === filter);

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

  const exportBackup = async () => {
    const data = await repo.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `split-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as BackupFile;
      const ok = await confirm({
        title: "Restore this backup?",
        message: `It has ${data.splits?.length ?? 0} splits. Splits with the same id are replaced; others are kept. Photos aren't included in backups.`,
        confirmLabel: "Restore",
      });
      if (!ok) return;
      const r = await repo.importAll(data);
      toast(`Restored ${r.splits} splits`);
      void load();
    } catch (e) {
      toast(e instanceof Error && e.message.includes("backup") ? e.message : "That file isn't a valid backup.");
    }
  };

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 pb-2 pt-[max(20px,env(safe-area-inset-top))]">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <ReceiptIndianRupee className="size-7" aria-hidden />
          Split
        </h1>
        <Link
          href="/split"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink px-4 text-[15px] font-medium text-bg hover:opacity-90"
        >
          <Plus className="size-[18px]" aria-hidden />
          New split
        </Link>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 pb-16 pt-3">
        {/* Totals */}
        <section aria-labelledby="owed-heading" className="rounded-2xl bg-surface p-4 shadow-card">
          <h2 id="owed-heading" className="text-sm font-medium text-ink-2">Still to collect</h2>
          {owedByPayer.length === 0 ? (
            <p className="mt-1 text-lg font-semibold">{splits === null ? "…" : "Nothing pending. All settled."}</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {owedByPayer.map((o) => (
                <li key={o.name} className="flex items-baseline justify-between gap-3">
                  <span>
                    Owed to <span className="font-semibold">{o.name}</span>
                    <span className="block text-sm text-ink-2">from {o.count} split{o.count > 1 ? "s" : ""}</span>
                  </span>
                  <Money value={o.amount} className="text-2xl font-semibold" />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Filter */}
        {rows.length > 0 && (
          <div className="-mx-4 overflow-x-auto px-4">
            <div className="flex min-w-max gap-2" role="group" aria-label="Filter by status">
              {(["all", "draft", "waiting", "settled"] as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={cx(
                    "min-h-11 rounded-full border px-4 text-sm font-medium",
                    filter === f ? "border-ink bg-ink text-bg" : "border-line-strong bg-surface hover:border-ink",
                  )}
                >
                  {{ all: "All", draft: "Drafts", waiting: "Waiting", settled: "Settled" }[f]}
                  <span className="money ml-1.5 opacity-70">{f === "all" ? rows.length : rows.filter((r) => r.status === f).length}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* List */}
        {splits !== null && rows.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line-strong p-8 text-center">
            <p className="text-lg font-semibold">No splits yet</p>
            <p className="mt-1 text-ink-2">Start one, snap the bill, and tag who had what.</p>
            <Link href="/split" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink px-4 font-medium text-bg">
              <Plus className="size-[18px]" aria-hidden />
              New split
            </Link>
          </div>
        )}

        <ul className="space-y-3">
          {visible.map(({ split, summary, status }) => {
            const debtors = summary.people.filter((p) => p.personId !== split.payerId);
            const payer = split.people.find((p) => p.id === split.payerId);
            return (
              <li key={split.id} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
                <div className="flex items-start gap-2 p-4 pb-2">
                  <Link href={`/split?id=${split.id}`} className="min-w-0 flex-1 rounded-lg">
                    <p className="truncate text-[17px] font-semibold">{split.title}</p>
                    <p className="text-sm text-ink-2">
                      {formatBillDate(split.bill.billDate) || new Date(split.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      {payer && ` · ${payer.name} paid`}
                    </p>
                  </Link>
                  <div className="text-right">
                    <Money value={summary.billTotal} className="text-[17px] font-semibold" />
                    <div className="mt-1"><StatusBadge status={status} /></div>
                  </div>
                </div>

                {/* Per-person paid tags */}
                <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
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
                        onClick={() => togglePaid(split, d.personId)}
                        className={cx(
                          "inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm",
                          paid ? "border-transparent bg-ok-bg text-ok" : "border-line-strong hover:border-ink",
                        )}
                      >
                        <span className="size-2.5 rounded-full" style={{ background: personColor(p?.colorIndex ?? 0) }} aria-hidden />
                        <span className="font-medium">{p?.name}</span>
                        <Money value={d.total} />
                        <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", paid ? "bg-ok text-surface" : "bg-ink/8 text-ink-2")}>
                          {paid ? "Paid" : "Not paid"}
                        </span>
                      </button>
                    );
                  })}
                  <IconButton label={`Delete ${split.title}`} className="ml-auto text-ink-2" onClick={() => remove(split)}>
                    <Trash2 className="size-[18px]" />
                  </IconButton>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Settings */}
        <section aria-labelledby="settings-heading" className="border-t border-line pt-5">
          <h2 id="settings-heading" className="mb-1 font-semibold">Backup & settings</h2>
          <p className="mb-3 text-sm text-ink-2">Splits are saved on this phone only. Export a backup now and then.</p>
          <div className="flex flex-wrap gap-2">
            <Button icon={<Download className="size-[18px]" />} onClick={exportBackup}>Export backup</Button>
            <Button icon={<Upload className="size-[18px]" />} onClick={() => fileRef.current?.click()}>Restore</Button>
            <Button
              icon={<KeyRound className="size-[18px]" />}
              onClick={() => {
                setPass(getPasscode());
                setPassOpen(true);
              }}
            >
              Scan passcode
            </Button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { void importBackup(e.target.files?.[0]); e.target.value = ""; }} />
        </section>
      </main>

      <Sheet
        open={passOpen}
        onClose={() => setPassOpen(false)}
        title="Scan passcode"
        footer={
          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              setPasscode(pass.trim());
              setPassOpen(false);
              toast("Passcode saved on this phone");
            }}
          >
            Save
          </Button>
        }
      >
        <p className="mb-4 text-ink-2">The passcode you set as <span className="money">APP_PASSCODE</span> in Vercel. Needed once per phone.</p>
        <Field label="Passcode">
          <input className={inputClass} type="password" value={pass} onChange={(e) => setPass(e.target.value)} />
        </Field>
      </Sheet>
    </div>
  );
}
