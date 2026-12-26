"use client";

import { Pen2Icon, TrashBinMinimalisticIcon } from "@solar-icons/react/linear";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AVATARS, nextAvatar, nextColorIndex, personColor } from "@/lib/colors";
import { repo } from "@/lib/db";
import { newId } from "@/lib/id";
import type { Person } from "@/lib/types";
import { AppProviders, Art3D, Avatar, Button, Card, IconButton, ScreenHeading, Sheet, TitleBar, cx, inputClass, useConfirm, useToast } from "./ui";

export function PeoplePage() {
  const { bfcacheId } = useRouter();
  return (
    <AppProviders>
      <People key={bfcacheId} />
    </AppProviders>
  );
}

const timestamp = () => Date.now();
const cleanName = (s: string) => s.trim().replace(/\s+/g, " ");

function People() {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [picking, setPicking] = useState<Person | null>(null);
  const editRef = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();
  const toast = useToast();

  useEffect(() => {
    void repo.listPeople().then(setPeople);
  }, []);

  useEffect(() => {
    if (editingId) editRef.current?.focus();
  }, [editingId]);

  const list = people ?? [];
  const taken = (n: string, exceptId?: string) => list.some((p) => p.id !== exceptId && p.name.toLowerCase() === n.toLowerCase());

  const add = async () => {
    const n = cleanName(name);
    if (!n) return setError("Type a name first.");
    if (taken(n)) return setError(`${n} is already saved.`);
    const person: Person = {
      id: newId(),
      name: n,
      colorIndex: nextColorIndex(list.map((p) => p.colorIndex)),
      avatar: nextAvatar(list.map((p) => p.avatar)),
      lastUsedAt: timestamp(),
    };
    await repo.savePerson(person);
    setPeople([person, ...list]);
    setName("");
    setError("");
    toast(`${n} saved`);
  };

  const rename = async (p: Person) => {
    const n = cleanName(editName);
    if (!n || n === p.name) return setEditingId(null);
    if (taken(n, p.id)) {
      toast(`${n} is already saved.`);
      return;
    }
    const next = { ...p, name: n };
    await repo.savePerson(next);
    setPeople(list.map((x) => (x.id === p.id ? next : x)));
    setEditingId(null);
  };

  const setAvatar = async (p: Person, avatar: number) => {
    const next = { ...p, avatar };
    await repo.savePerson(next);
    setPeople(list.map((x) => (x.id === p.id ? next : x)));
    setPicking(null);
  };

  const remove = async (p: Person) => {
    const ok = await confirm({
      title: `Remove ${p.name}?`,
      message: "They won't show up as a quick pick any more. Saved splits that include them are not changed.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    await repo.deletePerson(p.id);
    setPeople(list.filter((x) => x.id !== p.id));
  };

  return (
    <div className="min-h-dvh pb-28">
      <header className="px-5 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-2xl">
          <TitleBar title="People" />
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-5 px-5 pt-2">
        <ScreenHeading title="Saved names">Everyone you split with. They show up as quick picks when you start a new bill.</ScreenHeading>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <label className="sr-only" htmlFor="person-name">Name</label>
          <input
            id="person-name"
            className={inputClass}
            placeholder="Add a name"
            autoComplete="off"
            autoCapitalize="words"
            maxLength={40}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
            aria-invalid={!!error}
            aria-describedby={error ? "person-error" : undefined}
          />
          <Button type="submit" variant="primary">Add</Button>
        </form>
        {error && <p id="person-error" className="-mt-3 text-sm text-danger">{error}</p>}

        {people !== null && list.length === 0 && (
          <div className="flex flex-col items-center pt-4 text-center">
            <Art3D src={AVATARS[1]} size={120} className="animate-float" />
            <p className="mt-3 font-display text-lg font-bold tracking-[-0.02em]">No saved names yet</p>
            <p className="mt-1 text-[14px] text-ink-2">Add the friends and family you usually split bills with.</p>
          </div>
        )}

        {list.length > 0 && (
          <Card as="section">
            <ul className="divide-y divide-line" aria-label="Saved names">
              {list.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2 pl-4 pr-2">
                  <button type="button" onClick={() => setPicking(p)} aria-label={`Change ${p.name}’s picture`} className="rounded-full">
                    <Avatar person={p} size="lg" />
                  </button>
                  {editingId === p.id ? (
                    <form
                      className="flex min-w-0 flex-1 gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void rename(p);
                      }}
                    >
                      <label className="sr-only" htmlFor={`rename-${p.id}`}>New name for {p.name}</label>
                      <input
                        id={`rename-${p.id}`}
                        ref={editRef}
                        className={inputClass}
                        value={editName}
                        maxLength={40}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setEditingId(null);
                        }}
                      />
                      <Button type="submit" variant="primary" className="px-4">Save</Button>
                    </form>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{p.name}</span>
                        <span className="block text-xs text-ink-2">
                          Last used {new Date(p.lastUsedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                        </span>
                      </span>
                      <IconButton
                        label={`Rename ${p.name}`}
                        className="text-ink-2"
                        onClick={() => {
                          setEditName(p.name);
                          setEditingId(p.id);
                        }}
                      >
                        <Pen2Icon className="size-5" />
                      </IconButton>
                      <IconButton label={`Remove ${p.name}`} className="text-ink-3 hover:text-danger" onClick={() => remove(p)}>
                        <TrashBinMinimalisticIcon className="size-5" />
                      </IconButton>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
        {list.length > 0 && (
          <p className="text-center text-[13px] text-ink-2">Renaming here changes future splits only. Saved splits keep the name they had.</p>
        )}
        <Sheet open={!!picking} onClose={() => setPicking(null)} title={picking ? `Pick a face for ${picking.name}` : ""}>
          {picking && (
            <ul className="grid grid-cols-4 gap-3 pb-2">
              {AVATARS.map((src, i) => {
                const current = (picking.avatar ?? -1) === i;
                return (
                  <li key={src}>
                    <button
                      type="button"
                      aria-label={`Picture ${i + 1}`}
                      aria-pressed={current}
                      onClick={() => setAvatar(picking, i)}
                      className={cx(
                        "flex aspect-square w-full items-center justify-center rounded-full transition-transform hover:scale-105",
                        current ? "ring-[3px] ring-brand-2" : "ring-1 ring-line",
                      )}
                      style={{ background: `color-mix(in srgb, ${personColor(picking.colorIndex)} 18%, var(--surface))` }}
                    >
                      <Art3D src={src} size={56} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Sheet>
      </main>
    </div>
  );
}
