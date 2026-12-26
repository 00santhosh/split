"use client";

import { CopyIcon, DownloadMinimalisticIcon, ShareIcon } from "@solar-icons/react/linear";
import { useEffect, useState } from "react";
import { shareText } from "@/lib/share";
import { renderShareImage, shareFileName } from "@/lib/share-image";
import type { PersonSummary } from "@/lib/split";
import type { Split } from "@/lib/types";
import { Button, Sheet, Spinner, useToast } from "../ui";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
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

/** Preview one person's bill image, then share it (WhatsApp etc. via the phone's share sheet) or save it. */
export function ShareSheet({ split, person, onClose }: { split: Split; person: PersonSummary | null; onClose: () => void }) {
  const name = split.people.find((p) => p.id === person?.personId)?.name ?? "";
  return (
    <Sheet open={!!person} onClose={onClose} title={name ? `${name}’s bill` : "Bill"}>
      {person && <Preview key={person.personId} split={split} person={person} />}
    </Sheet>
  );
}

function Preview({ split, person }: { split: Split; person: PersonSummary }) {
  const toast = useToast();
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState("");
  const me = split.people.find((p) => p.id === person.personId)!;
  const file = image ? new File([image.blob], shareFileName(split, me), { type: "image/png" }) : null;
  const canShare = typeof navigator !== "undefined" && !!file && !!navigator.canShare?.({ files: [file] });

  useEffect(() => {
    let url = "";
    let live = true;
    renderShareImage({ split, person })
      .then((blob) => {
        url = URL.createObjectURL(blob);
        if (live) setImage({ blob, url });
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "Couldn't create the image."));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [split, person]);

  const save = () => {
    if (!image || !file) return;
    const a = document.createElement("a");
    a.href = image.url;
    a.download = file.name;
    a.click();
    toast("Image saved");
  };

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], text: `${me.name}, here’s your share of ${split.bill.storeName || split.title}.` });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      save();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-2xl bg-surface-2">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- local blob URL
          <img src={image.url} alt={`${me.name}’s share of the bill as an image`} className="max-h-[52dvh] w-auto" />
        ) : error ? (
          <p className="p-6 text-center text-[14px] text-danger" role="alert">{error}</p>
        ) : (
          <p className="flex items-center gap-2 text-[14px] text-ink-2" role="status">
            <Spinner className="size-4" /> Making the image…
          </p>
        )}
      </div>
      <div className="grid gap-2">
        {canShare ? (
          <Button variant="primary" className="w-full" icon={<ShareIcon className="size-5" />} onClick={share}>
            Share with {me.name}
          </Button>
        ) : (
          <Button variant="primary" className="w-full" disabled={!image} icon={<DownloadMinimalisticIcon className="size-5" />} onClick={save}>
            Save image
          </Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          {canShare && (
            <Button className="min-h-11 text-[14px]" disabled={!image} icon={<DownloadMinimalisticIcon className="size-[18px]" />} onClick={save}>
              Save
            </Button>
          )}
          <Button
            className={canShare ? "min-h-11 text-[14px]" : "col-span-2 min-h-11 text-[14px]"}
            icon={<CopyIcon className="size-[18px]" />}
            onClick={async () => toast((await copyText(shareText(split, person))) ? "Text copied" : "Couldn't copy")}
          >
            Copy as text
          </Button>
        </div>
      </div>
      <p className="text-center text-xs text-ink-3">Pick WhatsApp in your phone’s share menu to send the picture.</p>
    </div>
  );
}
