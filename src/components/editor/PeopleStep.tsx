"use client";

import { AddIcon, CloseIcon, Pen2Icon } from "@solar-icons/react/linear";
import { useEffect, useRef, useState } from "react";
import { gradientCss, nextAvatar, nextColorIndex, personGradient } from "@/lib/colors";
import { repo } from "@/lib/db";
import { newId } from "@/lib/id";
import type { Person, Split } from "@/lib/types";
import { Avatar, Button, IconButton, SectionTitle, cx, inputClass, useConfirm } from "../ui";

const LAST_PAYER_KEY = "split.lastPayerId";
const timestamp = () => Date.now();

function readLastPayer() {
  try {
    return localStorage.getItem(LAST_PAYER_KEY);
  } catch {
    return null;
  }
}

export function PeopleStep({
  split,
  update,
  onNext,
}: {
  split: Split;
  update: (fn: (s: Split) => Split) => void;
  onNext: () => void;
}) {
  const [saved, setSaved] = useState<Person[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();

  useEffect(() => {
    repo.listPeople().then((list) => {
      setSaved(list);
      if (list.length === 0) setAdding(true);
    });
  }, []);

  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  const selectedIds = split.people.map((p) => p.id);

  const choosePayer = (people: Split["people"], current: string) => {
    if (people.some((p) => p.id === current)) return current;
    const last = readLastPayer();
    if (last && people.some((p) => p.id === last)) return last;
    return people[0]?.id ?? "";
  };

  const toggle = (p: Person) => {
    update((s) => {
      const on = s.people.some((x) => x.id === p.id);
      const people = on
        ? s.people.filter((x) => x.id !== p.id)
        : [...s.people, { id: p.id, name: p.name, colorIndex: p.colorIndex, avatar: p.avatar }];
      return { ...s, people, payerId: choosePayer(people, s.payerId) };
    });
  };

  const addPerson = async () => {
    const trimmed = name.trim().replace(/\s+/g, " ");
    if (!trimmed) {
      setError("Type a name first.");
      return;
    }
    const list = saved ?? [];
    const existing = list.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      if (!selectedIds.includes(existing.id)) toggle(existing);
      setName("");
      setError("");
      setAdding(false);
      return;
    }
    const person: Person = {
      id: newId(),
      name: trimmed,
      colorIndex: nextColorIndex(list.map((p) => p.colorIndex)),
      avatar: nextAvatar(list.map((p) => p.avatar)),
      lastUsedAt: timestamp(),
    };
    await repo.savePerson(person);
    setSaved([person, ...list]);
    toggle(person);
    setName("");
    setError("");
    setAdding(false);
  };

  const removeSaved = async (p: Person) => {
    const ok = await confirm({
      title: `Remove ${p.name}?`,
      message: "They won't show up as a quick pick any more. Saved splits that include them are not changed.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    await repo.deletePerson(p.id);
    setSaved((list) => (list ?? []).filter((x) => x.id !== p.id));
    if (selectedIds.includes(p.id)) toggle(p);
  };

  const next = async () => {
    const now = timestamp();
    await Promise.all(
      (saved ?? []).filter((p) => selectedIds.includes(p.id)).map((p) => repo.savePerson({ ...p, lastUsedAt: now })),
    );
    try {
      localStorage.setItem(LAST_PAYER_KEY, split.payerId);
    } catch {
      /* ignore */
    }
    onNext();
  };

  const count = split.people.length;

  return (
    <div className="space-y-6">
      {/* The group so far, sitting on a violet card like a wallet balance. */}
      <section aria-labelledby="who-heading">
        <div className="card-grad tone-purple rounded-card px-4 pb-14 pt-5 text-center shadow-card">
          <span className="inline-flex rounded-full border border-white/50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-white/90">
            Who’s in this bill?
          </span>
          <h2 id="who-heading" className="mt-2 font-display text-[28px] font-extrabold leading-9 tracking-[-0.03em]" aria-live="polite">
            {count === 0 ? "Pick the people" : count === 1 ? "1 person" : `${count} people`}
          </h2>
          <p className="text-[13px] text-white/85">{count < 2 ? "Tap at least 2 faces below." : "Tap a face to take them out."}</p>
        </div>
        <div className="-mt-9 flex min-h-[72px] items-center justify-center px-4">
          {count === 0 ? (
            <div className="flex -space-x-3" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className="size-16 rounded-full border-2 border-dashed border-brand-pill bg-surface" />
              ))}
            </div>
          ) : (
            <ul className="flex flex-wrap justify-center -space-x-3" aria-label="People in this bill">
              {split.people.map((p, i) => (
                <li key={p.id} className="animate-rise relative" style={{ animationDelay: `${i * 40}ms`, zIndex: count - i }}>
                  <span className="block rounded-full p-[3px] shadow-pop" style={{ background: gradientCss(personGradient(p.colorIndex)) }}>
                    <Avatar person={p} size="xl" ring />
                  </span>
                  <span className="sr-only">{p.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="saved-heading" className="space-y-3">
        <SectionTitle
          id="saved-heading"
          right={
            saved && saved.length > 0 ? (
              <Button variant="ghost" className="min-h-11 px-3 text-[14px]" icon={<Pen2Icon className="size-[18px]" />} onClick={() => setEditing((e) => !e)}>
                {editing ? "Done" : "Edit"}
              </Button>
            ) : undefined
          }
        >
          {editing ? "Tap × to remove a saved name" : "Your people"}
        </SectionTitle>

        <ul className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-x-2 gap-y-3">
          {saved?.map((p) => {
            const on = selectedIds.includes(p.id);
            return (
              <li key={p.id} className="relative">
                <button
                  type="button"
                  aria-pressed={editing ? undefined : on}
                  aria-label={editing ? `Remove ${p.name} from saved names` : p.name}
                  onClick={() => (editing ? removeSaved(p) : toggle(p))}
                  className="flex w-full flex-col items-center gap-1.5 rounded-2xl py-1"
                >
                  <span
                    className={cx("relative block rounded-full p-[3px] transition-[background]", on && !editing && "shadow-pop")}
                    style={{ background: on && !editing ? gradientCss(personGradient(p.colorIndex)) : "transparent" }}
                  >
                    <Avatar person={p} size="xl" ring={on} className={cx(on && !editing && "animate-pop", editing && "animate-[float_1.6s_ease-in-out_infinite]")} />
                    {on && !editing && (
                      <span aria-hidden className="absolute bottom-0 right-0 inline-flex size-6 items-center justify-center rounded-full border-2 border-surface bg-ok-fill text-white">
                        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round"><path d="M6 12.5l4 4 8-9" /></svg>
                      </span>
                    )}
                    {editing && (
                      <span aria-hidden className="absolute -right-0.5 -top-0.5 inline-flex size-6 items-center justify-center rounded-full border-2 border-surface bg-danger text-white">
                        <CloseIcon className="size-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </span>
                  <span className={cx("w-full truncate text-center text-[13px]", on ? "font-bold text-ink" : "font-medium text-ink-2")}>{p.name}</span>
                </button>
              </li>
            );
          })}
          {!editing && (
            <li>
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="flex w-full flex-col items-center gap-1.5 rounded-2xl py-1"
              >
                <span className="m-[3px] inline-flex size-16 items-center justify-center rounded-full border-2 border-dashed border-brand-2/60 bg-brand-soft text-brand-ink">
                  <AddIcon className="size-7" aria-hidden />
                </span>
                <span className="text-[13px] font-semibold text-brand-ink">Add new</span>
              </button>
            </li>
          )}
        </ul>

        {adding && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void addPerson();
            }}
          >
            <label className="sr-only" htmlFor="new-name">New person’s name</label>
            <input
              id="new-name"
              ref={inputRef}
              className={inputClass}
              placeholder="Name"
              autoComplete="off"
              autoCapitalize="words"
              maxLength={40}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
              aria-invalid={!!error}
              aria-describedby={error ? "new-name-error" : undefined}
            />
            <Button type="submit" variant="primary">Add</Button>
            {saved && saved.length > 0 && (
              <IconButton label="Cancel adding" className="size-12" onClick={() => setAdding(false)}>
                <CloseIcon className="size-6" />
              </IconButton>
            )}
          </form>
        )}
        {error && <p id="new-name-error" className="text-sm text-danger">{error}</p>}
      </section>

      {count > 0 && (
        <section aria-labelledby="payer-heading" className="space-y-3">
          <div>
            <SectionTitle id="payer-heading">Who paid?</SectionTitle>
            <p className="text-[13px] text-ink-2">Everyone else will owe this person.</p>
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="payer-heading">
            {split.people.map((p) => {
              const on = split.payerId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => update((s) => ({ ...s, payerId: p.id }))}
                  className={cx(
                    "inline-flex min-h-11 items-center gap-2 rounded-full pl-1.5 pr-4 text-[14px] font-semibold transition-[background,box-shadow]",
                    on ? "animate-pop text-white shadow-pop" : "border border-line bg-surface shadow-xs hover:border-line-strong",
                  )}
                  style={on ? { background: gradientCss(personGradient(p.colorIndex)) } : undefined}
                >
                  <Avatar person={p} size="sm" ring={on} />
                  {p.name}
                  {on && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">PAID</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <Button variant="primary" className="w-full" disabled={count < 2 || !split.payerId} onClick={next}>
        {count < 2 ? "Pick at least 2 people" : "Next: the bill"}
      </Button>
    </div>
  );
}
