"use client";

import { Camera, ImagePlus, KeyRound, PencilLine, ScanLine, TriangleAlert, WifiOff, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DMART_BILL } from "@/lib/fixtures/dmart-bill";
import { compressImage } from "@/lib/image";
import { ScanError, getPasscode, scanBill, setPasscode } from "@/lib/scan-client";
import { scanToLines, type ScanResult } from "@/lib/scan-schema";
import { defaultTitle } from "@/lib/share";
import type { Split } from "@/lib/types";
import { Button, Field, IconButton, Sheet, inputClass, useConfirm } from "../ui";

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
  const [askPasscode, setAskPasscode] = useState(false);
  const [code, setCode] = useState("");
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
      if (e instanceof ScanError && e.code === "unauthorized") {
        setCode(getPasscode());
        setAskPasscode(true);
        return;
      }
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Add the bill</h2>
        <p className="text-ink-2">Take a clear photo, flat and in good light. Long bill? Add up to {MAX_PHOTOS} photos, top to bottom.</p>
      </div>

      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Bill photos">
          {urls.map((u, i) => (
            <li key={u} className="relative aspect-[3/4] overflow-hidden rounded-xl border border-line bg-paper">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob URLs */}
              <img src={u} alt={`Bill photo ${i + 1}`} className="size-full object-cover" />
              <IconButton
                label={`Remove photo ${i + 1}`}
                className="absolute right-1 top-1 bg-surface/90 shadow-card"
                disabled={!!busy}
                onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
              >
                <X className="size-4" />
              </IconButton>
              <span className="money absolute bottom-1 left-1 rounded-md bg-surface/90 px-1.5 text-xs">{i + 1}</span>
            </li>
          ))}
        </ul>
      )}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={uploadRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />

      <div className="grid grid-cols-2 gap-2">
        <Button icon={<Camera className="size-[18px]" />} disabled={!!busy || photos.length >= MAX_PHOTOS} onClick={() => cameraRef.current?.click()}>
          Take photo
        </Button>
        <Button icon={<ImagePlus className="size-[18px]" />} disabled={!!busy || photos.length >= MAX_PHOTOS} onClick={() => uploadRef.current?.click()}>
          Upload
        </Button>
      </div>

      {busy === "scan" ? (
        <div className="rounded-2xl border border-line bg-surface p-4" role="status">
          <div className="flex items-center gap-3">
            <ScanLine className="size-6 animate-pulse text-split" aria-hidden />
            <div className="flex-1">
              <p className="font-medium">Reading your bill…</p>
              <p className="text-sm text-ink-2">Usually 10–30 seconds. We double-check the totals.</p>
            </div>
          </div>
          <Button className="mt-3 w-full" onClick={() => abortRef.current?.abort()}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button
          variant="primary"
          className="w-full"
          disabled={photos.length === 0 || !!busy}
          loading={busy === "compress"}
          icon={<ScanLine className="size-[18px]" />}
          onClick={scan}
        >
          {busy === "compress" ? "Preparing photo…" : "Scan bill"}
        </Button>
      )}

      {error && (
        <div role="alert" className="rounded-2xl border border-warn/40 bg-warn-bg p-4 text-ink">
          <div className="flex gap-3">
            {error.code === "offline" ? <WifiOff className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden /> : <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />}
            <p>{error.message}</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {photos.length > 0 && error.code !== "config" && <Button onClick={scan}>Try again</Button>}
            <Button onClick={onManual} icon={<PencilLine className="size-[18px]" />}>Enter by hand</Button>
          </div>
        </div>
      )}

      <div className="flex flex-col items-center gap-1 border-t border-line pt-4">
        <Button variant="ghost" icon={<PencilLine className="size-[18px]" />} onClick={onManual}>
          {split.lines.length ? "Keep the current lines" : "Skip the photo, enter lines by hand"}
        </Button>
        <Button variant="ghost" className="text-ink-2" onClick={useSample}>
          Try a sample bill
        </Button>
      </div>

      <Sheet
        open={askPasscode}
        onClose={() => setAskPasscode(false)}
        title="App passcode"
        footer={
          <Button
            variant="primary"
            className="w-full"
            icon={<KeyRound className="size-[18px]" />}
            disabled={!code.trim()}
            onClick={() => {
              setPasscode(code.trim());
              setAskPasscode(false);
              void scan();
            }}
          >
            Save and scan
          </Button>
        }
      >
        <p className="mb-4 text-ink-2">
          Scanning is protected so strangers can’t use up the free quota. Enter the passcode set as <span className="money">APP_PASSCODE</span> in Vercel. This phone will remember it.
        </p>
        <Field label="Passcode">
          <input className={inputClass} type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} />
        </Field>
      </Sheet>
    </div>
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
