"use client";

import { ArrowRight, Equal, RotateCcw, Rows3 } from "lucide-react";
import { useMemo } from "react";
import { SPLIT_COLOR, UNTAGGED_COLOR, personColor } from "@/lib/colors";
import { computeSummary, isLineUntagged, leftoverUnits, resetAssignments, splitAllUntagged } from "@/lib/split";
import type { Assignment, Line, Split, SplitPerson } from "@/lib/types";
import { Button, Chip, Money, Stepper, cx, useConfirm } from "../ui";

/** Colours for the coloured edge of a line, showing who it belongs to. */
function edgeColors(line: Line, people: SplitPerson[]): string[] {
  const a = line.assignment;
  const color = (id: string) => personColor(people.find((p) => p.id === id)?.colorIndex ?? 0);
  switch (a.type) {
    case "person":
      return people.some((p) => p.id === a.personId) ? [color(a.personId)] : [UNTAGGED_COLOR];
    case "split":
      return [SPLIT_COLOR];
    case "proportional":
      return [SPLIT_COLOR];
    case "units": {
      const segs: string[] = [];
      for (const p of people) for (let i = 0; i < (a.units[p.id] ?? 0); i++) segs.push(color(p.id));
      const left = leftoverUnits(line);
      for (let i = 0; i < left; i++) segs.push(a.sharedWith.length ? SPLIT_COLOR : UNTAGGED_COLOR);
      return segs.length ? segs : [UNTAGGED_COLOR];
    }
    default:
      return [UNTAGGED_COLOR];
  }
}

export function AssignStep({
  split,
  update,
  onNext,
}: {
  split: Split;
  update: (fn: (s: Split) => Split) => void;
  onNext: () => void;
}) {
  const confirm = useConfirm();
  const summary = useMemo(() => computeSummary(split), [split]);
  const people = split.people;

  const setAssignment = (lineId: string, assignment: Assignment) =>
    update((s) => ({ ...s, lines: s.lines.map((l) => (l.id === lineId ? { ...l, assignment } : l)) }));

  const reset = async () => {
    const ok = await confirm({ title: "Reset all tags?", message: "Every line goes back to untagged. Lines and prices stay as they are.", confirmLabel: "Reset", danger: true });
    if (ok) update((s) => ({ ...s, lines: resetAssignments(s.lines) }));
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Who had what?</h2>
        <p className="text-ink-2">Tap a name for each line, or Split to share it.</p>
      </div>

      <div className="rounded-2xl border border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={cx("font-medium", summary.untaggedLineCount ? "text-ink" : "text-ok")} aria-live="polite">
            {summary.untaggedLineCount
              ? `${summary.untaggedLineCount} of ${summary.itemLineCount} lines untagged`
              : "All lines tagged"}
          </p>
          <div className="flex gap-2">
            <Button
              className="min-h-11 px-3 text-sm"
              icon={<Equal className="size-4" />}
              disabled={summary.untaggedLineCount === 0}
              onClick={() => update((s) => ({ ...s, lines: splitAllUntagged(s.lines, s.people) }))}
            >
              Split all untagged
            </Button>
            <Button className="min-h-11 px-3 text-sm" icon={<RotateCcw className="size-4" />} onClick={reset}>
              Reset
            </Button>
          </div>
        </div>
      </div>

      <ul className="space-y-2">
        {split.lines.map((line) => (
          <LineCard key={line.id} line={line} people={people} untagged={isLineUntagged(line, people)} onChange={(a) => setAssignment(line.id, a)} />
        ))}
      </ul>

      <Button variant="primary" className="w-full" onClick={onNext} icon={<ArrowRight className="size-[18px]" />}>
        See summary
      </Button>
    </div>
  );
}

function LineCard({
  line,
  people,
  untagged,
  onChange,
}: {
  line: Line;
  people: SplitPerson[];
  untagged: boolean;
  onChange: (a: Assignment) => void;
}) {
  const a = line.assignment;
  const allIds = people.map((p) => p.id);
  const canUnits = line.kind === "item" && Number.isInteger(line.qty) && line.qty > 1;
  const edges = edgeColors(line, people);
  // Un-tapping a chip: items go back to untagged, discounts/charges back to "by share".
  const clear: Assignment = line.kind === "item" ? { type: "none" } : { type: "proportional" };

  const toggleSharer = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

  return (
    <li className="relative overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      {/* Coloured edge stamp: one segment per unit / owner */}
      <div aria-hidden className="absolute inset-y-0 left-0 flex w-1.5 flex-col">
        {edges.map((c, i) => (
          <span key={i} className="flex-1" style={{ background: c }} />
        ))}
      </div>
      <div className="py-3 pl-5 pr-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium">
              {line.name}
              {untagged && <span className="sr-only"> (untagged)</span>}
            </p>
            <p className="money text-xs text-ink-2">
              {line.kind === "item" ? `${line.qty} × ` : line.kind === "discount" ? "Discount · " : "Charge · "}
              {line.kind === "item" ? <Money value={line.unitPrice} /> : "spread by share by default"}
            </p>
          </div>
          <Money value={line.total} className="text-[15px] font-medium" />
        </div>

        <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label={`Who had ${line.name}`}>
          {line.kind !== "item" && (
            <Chip color={SPLIT_COLOR} selected={a.type === "proportional"} onClick={() => onChange({ type: "proportional" })}>
              By share
            </Chip>
          )}
          {people.map((p) => (
            <Chip
              key={p.id}
              color={personColor(p.colorIndex)}
              selected={a.type === "person" && a.personId === p.id}
              onClick={() => onChange(a.type === "person" && a.personId === p.id ? clear : { type: "person", personId: p.id })}
            >
              {p.name}
            </Chip>
          ))}
          <Chip color={SPLIT_COLOR} selected={a.type === "split"} onClick={() => onChange(a.type === "split" ? clear : { type: "split", personIds: allIds })}>
            Split
          </Chip>
          {canUnits && (
            <button
              type="button"
              aria-pressed={a.type === "units"}
              onClick={() => onChange(a.type === "units" ? { type: "none" } : { type: "units", units: {}, sharedWith: [] })}
              className={cx(
                "inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[15px] font-medium",
                a.type === "units" ? "border-ink bg-ink text-bg" : "border-line-strong bg-surface hover:border-ink",
              )}
            >
              <Rows3 className="size-4" aria-hidden />
              By units
            </button>
          )}
        </div>

        {a.type === "split" && (
          <div className="mt-3 rounded-xl bg-paper p-3">
            <p className="mb-2 text-sm text-ink-2">Shared equally by:</p>
            <div className="flex flex-wrap gap-2">
              {people.map((p) => (
                <Chip
                  key={p.id}
                  color={personColor(p.colorIndex)}
                  selected={a.personIds.includes(p.id)}
                  onClick={() => {
                    const next = toggleSharer(a.personIds, p.id);
                    if (next.length) onChange({ type: "split", personIds: next });
                  }}
                >
                  {p.name}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {a.type === "units" && (
          <UnitsEditor line={line} people={people} a={a} onChange={onChange} toggleSharer={toggleSharer} />
        )}
      </div>
    </li>
  );
}

function UnitsEditor({
  line,
  people,
  a,
  onChange,
  toggleSharer,
}: {
  line: Line;
  people: SplitPerson[];
  a: Extract<Assignment, { type: "units" }>;
  onChange: (a: Assignment) => void;
  toggleSharer: (ids: string[], id: string) => string[];
}) {
  const used = Object.values(a.units).reduce((x, y) => x + y, 0);
  const left = line.qty - used;
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-paper p-3">
      {people.map((p) => {
        const n = a.units[p.id] ?? 0;
        return (
          <div key={p.id} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-medium">
              <span aria-hidden className="size-3 rounded-full" style={{ background: personColor(p.colorIndex) }} />
              {p.name}
            </span>
            <Stepper label={p.name} value={n} max={n + left} onChange={(v) => onChange({ ...a, units: { ...a.units, [p.id]: v } })} />
          </div>
        );
      })}
      {left > 0 && (
        <div className="border-t border-line pt-2">
          <p className="mb-2 text-sm text-ink-2">
            {left} unit{left > 1 ? "s" : ""} left: {a.sharedWith.length ? "shared by" : "tap names to share them"}
          </p>
          <div className="flex flex-wrap gap-2">
            {people.map((p) => (
              <Chip key={p.id} color={personColor(p.colorIndex)} selected={a.sharedWith.includes(p.id)} onClick={() => onChange({ ...a, sharedWith: toggleSharer(a.sharedWith, p.id) })}>
                {p.name}
              </Chip>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
