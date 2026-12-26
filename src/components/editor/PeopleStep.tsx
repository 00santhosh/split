"use client";

import { AddIcon, CloseCircleIcon, CloseIcon, Pen2Icon } from "@solar-icons/react/linear";
import { useEffect, useRef, useState } from "react";
import { nextColorIndex, personColor } from "@/lib/colors";
import { repo } from "@/lib/db";
import { newId } from "@/lib/id";
import type { Person, Split } from "@/lib/types";
import { Avatar, Button, Chip, IconButton, ScreenHeading, cx, inputClass, useConfirm } from "../ui";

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
        : [...s.people, { id: p.id, name: p.name, colorIndex: p.colorIndex }];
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

  return (
    <div className="space-y-8">
      <section aria-labelledby="who-heading" className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <ScreenHeading id="who-heading" title="Who’s in this bill?">Tap everyone who shares it. At least 2 people.</ScreenHeading>
          {saved && saved.length > 0 && (
            <Button variant="ghost" className="min-h-11 shrink-0 px-3 text-[14px]" icon={<Pen2Icon className="size-[18px]" />} onClick={() => setEditing((e) => !e)}>
              {editing ? "Done" : "Edit"}
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {saved?.map((p) =>
            editing ? (
              <span key={p.id} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-line bg-surface pl-1.5 shadow-xs">
                <Avatar name={p.name} color={personColor(p.colorIndex)} size="sm" />
                <span className="ml-1 text-[14px] font-medium">{p.name}</span>
                <IconButton label={`Remove ${p.name} from saved names`} onClick={() => removeSaved(p)} className="text-ink-3 hover:text-danger">
                  <CloseCircleIcon className="size-5" />
                </IconButton>
              </span>
            ) : (
              <Chip key={p.id} color={personColor(p.colorIndex)} selected={selectedIds.includes(p.id)} onClick={() => toggle(p)}>
                {p.name}
              </Chip>
            ),
          )}
          {!adding && !editing && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-dashed border-brand-ink/50 bg-brand-tint px-3.5 text-[14px] font-semibold text-brand-ink hover:border-brand-ink"
            >
              <AddIcon className="size-[18px]" aria-hidden />
              Add new
            </button>
          )}
        </div>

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

      {split.people.length > 0 && (
        <section aria-labelledby="payer-heading" className="space-y-4">
          <ScreenHeading id="payer-heading" title="Who paid?">Everyone else will owe this person.</ScreenHeading>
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
                    "inline-flex min-h-11 items-center gap-2 rounded-full pl-1.5 pr-4 text-[14px] font-semibold transition-colors",
                    on ? "bg-brand text-white shadow-xs" : "border border-line bg-surface shadow-xs hover:border-line-strong",
                  )}
                >
                  <Avatar name={p.name} color={personColor(p.colorIndex)} size="sm" />
                  {p.name}
                  {on && <span className="text-[12px] font-medium text-white/80">paid</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <Button variant="primary" className="w-full" disabled={split.people.length < 2 || !split.payerId} onClick={next}>
        {split.people.length < 2 ? "Pick at least 2 people" : "Next: the bill"}
      </Button>
    </div>
  );
}
