"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { repo } from "@/lib/db";
import { newId } from "@/lib/id";
import { defaultTitle } from "@/lib/share";
import type { Split } from "@/lib/types";

function emptySplit(): Split {
  const now = Date.now();
  return {
    id: newId(),
    title: defaultTitle(null, null),
    createdAt: now,
    updatedAt: now,
    people: [],
    payerId: "",
    lines: [],
    bill: { currency: "INR" },
    paid: {},
    photoCount: 0,
  };
}

/**
 * Loads a split (or starts a new one) and autosaves every change.
 * A new split is only written to storage after its first real change, so opening "New split"
 * and backing out doesn't leave empty drafts behind.
 */
export function useSplitDraft(id: string | null) {
  const [split, setSplit] = useState<Split | null>(null);
  /** The split as it was when opened (used to pick the starting step once). */
  const [initial, setInitial] = useState<Split | null>(null);
  const [photos, setPhotosState] = useState<Blob[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [isNew, setIsNew] = useState(!id);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Split | null>(null);
  const persisted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!id) {
        const s = emptySplit();
        latest.current = s;
        setSplit(s);
        setInitial(s);
        setIsNew(true);
        return;
      }
      const s = await repo.getSplit(id);
      if (cancelled) return;
      if (!s) {
        setNotFound(true);
        return;
      }
      persisted.current = true;
      latest.current = s;
      setSplit(s);
      setInitial(s);
      setIsNew(false);
      setPhotosState(await repo.getPhotos(id));
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const flush = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (latest.current && persisted.current) await repo.saveSplit(latest.current);
  }, []);

  // Works from the ref (not a state updater) so several updates in a row all apply, and side effects run once.
  const update = useCallback((fn: (s: Split) => Split) => {
    const prev = latest.current;
    if (!prev) return;
    const next = { ...fn(prev), updatedAt: Date.now() };
    latest.current = next;
    setSplit(next);
    if (!persisted.current) {
      persisted.current = true;
      // First save: also put the id in the URL so a reload reopens this split.
      window.history.replaceState(null, "", `/split?id=${next.id}`);
      setIsNew(false);
    }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      if (latest.current) void repo.saveSplit(latest.current);
    }, 350);
  }, []);

  const setPhotos = useCallback(
    async (next: Blob[]) => {
      setPhotosState(next);
      update((s) => ({ ...s, photoCount: next.length }));
      // update() marks it persisted; make sure the split row exists before its photos.
      await flush();
      if (latest.current) await repo.setPhotos(latest.current.id, next);
    },
    [update, flush],
  );

  // Save when the tab is hidden or closed.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      void flush();
    };
  }, [flush]);

  return { split, initial, update, photos, setPhotos, notFound, isNew, flush };
}
