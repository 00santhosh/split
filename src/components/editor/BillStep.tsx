"use client";

import {
  BillListIcon,
  CameraIcon,
  ChecklistMinimalisticIcon,
  DangerTriangleIcon,
  GalleryRoundIcon,
  PenNewSquareIcon,
  ScannerIcon,
  UsersGroupRoundedIcon,
  WiFiRouterMinimalisticIcon,
} from "@solar-icons/react/bold";
import { AltArrowRightIcon, CloseIcon } from "@solar-icons/react/linear";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DMART_BILL } from "@/lib/fixtures/dmart-bill";
import { compressImage } from "@/lib/image";
import { ScanError, scanBill } from "@/lib/scan-client";
import { scanToLines, type ScanResult } from "@/lib/scan-schema";
import { defaultTitle } from "@/lib/share";
import type { Split } from "@/lib/types";
import { ScanBillArt } from "../illustrations";
import { Button, Card, IconButton, IconDisc, IconTile, ScreenHeading, SectionTitle, Spinner, Timeline, useConfirm } from "../ui";

const MAX_PHOTOS = 4;

export function BillStep({
  split,
  update,
  photos,
  setPhotos,
  onScanned,
  onManual,
}: {
  split: Split;
  update: (fn: (s: Split) => Split) => void;
  photos: Blob[];
  setPhotos: (p: Blob[]) => Promise<void>;
  onScanned: () => void;
  onManual: () => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"compress" | "scan" | null>(null);
  const [error, setError] = useState<ScanError | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const confirm = useConfirm();

  const urls = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    setBusy("compress");
    try {
      const room = MAX_PHOTOS - photos.length;
      const picked = Array.from(files).slice(0, room);
      const compressed = await Promise.all(picked.map((f) => compressImage(f)));
      await setPhotos([...photos, ...compressed]);
      if (files.length > room) setError(new ScanError("bad_request", `Only ${MAX_PHOTOS} photos per bill. Extra photos were skipped.`));
    } catch (e) {
      setError(new ScanError("bad_request", e instanceof Error ? e.message : "Couldn't read that photo."));
    } finally {
      setBusy(null);
    }
  };

  const applyScan = (result: ScanResult) => {
    const { lines, bill } = scanToLines(result);
    update((s) => {
      const titleUntouched = s.title === defaultTitle(s.bill.storeName, s.bill.billDate) || s.lines.length === 0;
      return {
        ...s,
        lines,
        bill,
        title: titleUntouched ? defaultTitle(bill.storeName, bill.billDate) : s.title,
      };
    });
    onScanned();
  };

  const confirmReplace = async () => {
    if (split.lines.length === 0) return true;
    return confirm({
      title: "Replace the current lines?",
      message: `This bill already has ${split.lines.length} lines. Scanning again replaces them and their tags.`,
      confirmLabel: "Replace",
      danger: true,
    });
  };

  const scan = async () => {
    if (!(await confirmReplace())) return;
    setError(null);
    setBusy("scan");
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const { result } = await scanBill(photos, ctrl.signal);
      if (result.problem && result.lines.length === 0) {
        setError(new ScanError("bad_output", problemMessage(result.problem)));
        return;
      }
      applyScan(result);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setError(e instanceof ScanError ? e : new ScanError("upstream", e instanceof Error ? e.message : "Couldn't scan the bill."));
    } finally {
      setBusy(null);
      abortRef.current = null;
    }
  };

  const useSample = async () => {
    if (!(await confirmReplace())) return;
    applyScan(DMART_BILL);
  };

  const full = photos.length >= MAX_PHOTOS;

  if (busy === "scan") {
    return (
      <div className="flex flex-col items-center gap-5 pt-2 text-center" role="status">
        <ScanBillArt />
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-bold tracking-[-0.03em]">Reading your bill…</h2>
          <p className="text-[14px] text-ink-2">Usually 10–30 seconds. Keep this screen open.</p>
        </div>
        <Card className="w-full px-3 py-4 text-left">
          <Timeline
            steps={[
              { title: "Photos ready", text: `${photos.length} photo${photos.length > 1 ? "s" : ""}, compressed for upload.`, state: "done" },
              { title: "Reading every line", text: "Names, quantities, prices, discounts and charges.", state: "active" },
              { title: "Checking the total", text: "The lines are added up and matched with the printed total.", state: "todo" },
            ]}
          />
        </Card>
        <Button variant="outline" className="w-full" onClick={() => abortRef.current?.abort()}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ScreenHeading title="Add the bill">
        Take a clear photo, flat and in good light. Long bill? Add up to {MAX_PHOTOS} photos, top to bottom.
      </ScreenHeading>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={uploadRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />

      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-3">
          <OptionTile icon={<CameraIcon className="size-6" />} label="Use camera" disabled={!!busy || full} onClick={() => cameraRef.current?.click()} />
          <OptionTile icon={<GalleryRoundIcon className="size-6" />} label="Gallery" disabled={!!busy || full} onClick={() => uploadRef.current?.click()} />
          <OptionTile icon={<PenNewSquareIcon className="size-6" />} label="Type it in" onClick={onManual} />
        </div>
        <button
          type="button"
          onClick={useSample}
          className="flex w-full items-center gap-3 rounded-card border border-card-border bg-surface px-3 py-4 text-left shadow-card hover:border-line-strong"
        >
          <IconTile className="size-8 rounded-lg">
            <BillListIcon className="size-5" />
          </IconTile>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium">Try a sample bill</span>
            <span className="block text-[11px] text-ink-2">A supermarket bill, to see how splitting works</span>
          </span>
          <AltArrowRightIcon className="size-4 shrink-0 text-ink-3" aria-hidden />
        </button>
      </div>

      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Bill photos">
          {urls.map((u, i) => (
            <li key={u} className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-card-border bg-paper shadow-card">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob URLs */}
              <img src={u} alt={`Bill photo ${i + 1}`} className="size-full object-cover" />
              <IconButton
                label={`Remove photo ${i + 1}`}
                className="absolute right-1 top-1 bg-surface/90 shadow-card"
                disabled={!!busy}
                onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
              >
                <CloseIcon className="size-5" />
              </IconButton>
              <span className="money absolute bottom-1.5 left-1.5 rounded-full bg-surface/90 px-2 text-xs font-semibold">{i + 1}</span>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <div role="alert" className="rounded-card bg-warn-bg p-4 text-ink">
          <div className="flex gap-3">
            {error.code === "offline" ? <WiFiRouterMinimalisticIcon className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden /> : <DangerTriangleIcon className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />}
            <p className="text-[14px]">{error.message}</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {photos.length > 0 && error.code !== "config" && <Button variant="outline" className="min-h-11" onClick={scan}>Try again</Button>}
            <Button variant="outline" className="min-h-11" onClick={onManual}>Enter by hand</Button>
          </div>
        </div>
      )}

      {(photos.length > 0 || split.lines.length > 0) && (
        <div className="space-y-2">
          <Button
            variant="primary"
            className="w-full"
            disabled={photos.length === 0 || !!busy}
            loading={busy === "compress"}
            icon={<ScannerIcon className="size-5" />}
            onClick={scan}
          >
            {busy === "compress" ? "Preparing photo…" : photos.length === 0 ? "Add a photo to scan" : "Scan bill"}
          </Button>
          {split.lines.length > 0 && (
            <Button variant="ghost" className="w-full" onClick={onManual}>
              Keep the current lines
            </Button>
          )}
        </div>
      )}
      {photos.length === 0 && busy === "compress" && (
        <p className="flex items-center justify-center gap-2 text-[14px] text-ink-2" role="status">
          <Spinner className="size-4" /> Preparing photo…
        </p>
      )}

      <section aria-labelledby="how-heading" className="space-y-4 border-t border-line pt-5">
        <SectionTitle id="how-heading">How it works</SectionTitle>
        <Timeline
          numbered
          steps={[
            { title: "Snap the bill. Every line is read for you.", icon: <IconTile><CameraIcon className="size-5" /></IconTile> },
            { title: "Check the lines. Anything that doesn’t add up is pointed out.", icon: <IconTile><ChecklistMinimalisticIcon className="size-5" /></IconTile> },
            { title: "Tag who had what, and send each person their share.", icon: <IconTile><UsersGroupRoundedIcon className="size-5" /></IconTile> },
          ]}
        />
      </section>
    </div>
  );
}

function OptionTile({ icon, label, onClick, disabled }: { icon: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center justify-center gap-2 rounded-card border border-card-border bg-surface px-2 py-5 shadow-card hover:border-line-strong disabled:opacity-45"
    >
      <IconDisc>{icon}</IconDisc>
      <span className="text-[13px] font-medium leading-4">{label}</span>
    </button>
  );
}

function problemMessage(problem: string) {
  switch (problem) {
    case "blurry":
      return "The photo is too blurry to read. Hold the phone steady, in good light, and try again.";
    case "cut_off":
      return "Part of the bill is cut off. Add another photo of the missing part, or retake it.";
    case "glare":
      return "There's too much glare on the bill. Tilt it away from the light and retake.";
    case "not_a_bill":
      return "This doesn't look like a bill. Try another photo.";
    default:
      return "Couldn't read this bill clearly. Retake the photo, or enter the lines by hand.";
  }
}
