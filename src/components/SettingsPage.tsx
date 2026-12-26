"use client";

import { DownloadMinimalisticIcon, ShieldCheckIcon, UploadMinimalisticIcon, UserIcon } from "@solar-icons/react/bold";
import { AltArrowRightIcon } from "@solar-icons/react/linear";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { repo, type BackupFile } from "@/lib/db";
import { readMyName, saveMyName } from "@/lib/history";
import { AppProviders, Card, IconTile, SectionTitle, TitleBar, inputClass, useConfirm, useToast } from "./ui";

export function SettingsPage() {
  const { bfcacheId } = useRouter();
  return (
    <AppProviders>
      <Settings key={bfcacheId} />
    </AppProviders>
  );
}

function RowButton({ icon, title, text, onClick }: { icon: ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-brand-tint">
      <IconTile>{icon}</IconTile>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="block text-xs text-ink-2">{text}</span>
      </span>
      <AltArrowRightIcon className="size-4 shrink-0 text-ink-3" aria-hidden />
    </button>
  );
}

function Settings() {
  const [name, setName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();
  const toast = useToast();

  useEffect(() => {
    const t = setTimeout(() => setName(readMyName()), 0);
    return () => clearTimeout(t);
  }, []);

  const exportBackup = async () => {
    const data = await repo.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `split-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Backup saved to your downloads");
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
    } catch (e) {
      toast(e instanceof Error && e.message.includes("backup") ? e.message : "That file isn't a valid backup.");
    }
  };

  return (
    <div className="min-h-dvh pb-28">
      <header className="px-5 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-2xl">
          <TitleBar title="Settings" />
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-6 px-5 pt-2">
        <section aria-labelledby="you-heading" className="space-y-3">
          <SectionTitle id="you-heading">You</SectionTitle>
          <Card className="flex items-center gap-3 p-4">
            <IconTile>
              <UserIcon className="size-6" />
            </IconTile>
            <label className="min-w-0 flex-1">
              <span className="mb-1 block text-[13px] font-semibold">Your name</span>
              <input
                className={inputClass}
                value={name}
                placeholder="For the greeting on Home"
                maxLength={30}
                autoCapitalize="words"
                onChange={(e) => {
                  setName(e.target.value);
                  saveMyName(e.target.value);
                }}
              />
            </label>
          </Card>
        </section>

        <section aria-labelledby="backup-heading" className="space-y-3">
          <SectionTitle id="backup-heading">Backup</SectionTitle>
          <Card className="divide-y divide-line overflow-hidden">
            <RowButton
              icon={<DownloadMinimalisticIcon className="size-6" />}
              title="Export backup"
              text="Save every split and name to a file"
              onClick={exportBackup}
            />
            <RowButton
              icon={<UploadMinimalisticIcon className="size-6" />}
              title="Restore from a backup"
              text="Bring splits back from a backup file"
              onClick={() => fileRef.current?.click()}
            />
          </Card>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              void importBackup(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </section>

        <section aria-labelledby="privacy-heading" className="space-y-3">
          <SectionTitle id="privacy-heading">Your data</SectionTitle>
          <Card className="flex gap-3 p-4">
            <IconTile className="bg-ok-bg text-ok">
              <ShieldCheckIcon className="size-6" />
            </IconTile>
            <div className="space-y-1.5 text-[13px] leading-5 text-ink-2">
              <p>
                <span className="font-semibold text-ink">Splits stay on this phone.</span> There’s no account. Clearing the browser’s data deletes them, so export a backup now and then.
              </p>
              <p>When you scan, the bill photo is sent to Google Gemini to read the lines. This app’s server doesn’t keep it, but on Gemini’s free tier Google may use it to improve its services.</p>
            </div>
          </Card>
        </section>
      </main>
    </div>
  );
}
