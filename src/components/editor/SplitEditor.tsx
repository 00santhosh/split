"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { AppProviders, cx } from "../ui";
import { AssignStep } from "./AssignStep";
import { BillStep } from "./BillStep";
import { PeopleStep } from "./PeopleStep";
import { ReviewStep } from "./ReviewStep";
import { OwesBar, SummaryStep } from "./SummaryStep";
import { useSplitDraft } from "./useSplitDraft";

const STEPS = [
  { key: "people", label: "People" },
  { key: "bill", label: "Bill" },
  { key: "review", label: "Items" },
  { key: "assign", label: "Assign" },
  { key: "summary", label: "Summary" },
] as const;
type Step = (typeof STEPS)[number]["key"];

export function SplitEditor() {
  // Next keeps page state alive between visits (cacheComponents / <Activity>).
  // Keying on bfcacheId gives a fresh editor on every new visit, but keeps it on browser back/forward.
  const { bfcacheId } = useRouter();
  return (
    <AppProviders>
      <Editor key={bfcacheId} />
    </AppProviders>
  );
}

function Editor() {
  const params = useSearchParams();
  const router = useRouter();
  const [id] = useState(() => params.get("id"));
  const { split, initial, update, photos, setPhotos, notFound, flush } = useSplitDraft(id);
  const [chosenStep, setStep] = useState<Step | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  // Opening a split: start where it made sense when it was opened, until the person picks a step.
  const step: Step | null =
    chosenStep ?? (!initial ? null : initial.people.length < 2 ? "people" : initial.lines.length === 0 ? "bill" : "summary");

  const go = (s: Step) => {
    setStep(s);
    window.scrollTo({ top: 0 });
    // Move focus to the content for screen readers / keyboard users.
    requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }));
  };

  if (notFound) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-medium">This split doesn’t exist any more.</p>
        <Link href="/" className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4">Back to saved splits</Link>
      </main>
    );
  }
  if (!split || !step) {
    return <main className="mx-auto max-w-2xl px-4 py-16 text-center text-ink-2" aria-busy="true">Loading…</main>;
  }

  const hasPeople = split.people.length >= 2 && !!split.payerId;
  const enabled: Record<Step, boolean> = {
    people: true,
    bill: hasPeople,
    review: hasPeople,
    assign: hasPeople && split.lines.length > 0,
    summary: hasPeople && split.lines.length > 0,
  };
  const showBar = step === "assign" || step === "summary";
  const done = async () => {
    await flush();
    router.push("/");
  };

  return (
    <div className={cx("min-h-dvh", showBar && "pb-24")}>
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-1 px-2 pt-[env(safe-area-inset-top)]">
          <Link href="/" onClick={() => void flush()} aria-label="Back to saved splits" className="inline-flex size-11 items-center justify-center rounded-xl hover:bg-ink/5">
            <ChevronLeft className="size-6" />
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold">{split.title}</h1>
        </div>
        <nav aria-label="Steps" className="mx-auto max-w-2xl overflow-x-auto px-2">
          <ol className="flex min-w-max gap-1 pb-2">
            {STEPS.map((s, i) => (
              <li key={s.key}>
                <button
                  type="button"
                  disabled={!enabled[s.key]}
                  aria-current={step === s.key ? "step" : undefined}
                  onClick={() => go(s.key)}
                  className={cx(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium disabled:opacity-35",
                    step === s.key ? "bg-ink text-bg" : "text-ink-2 hover:bg-ink/5",
                  )}
                >
                  <span className="money text-xs">{i + 1}</span>
                  {s.label}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </header>

      <main ref={mainRef} tabIndex={-1} className="mx-auto max-w-2xl px-4 py-5 focus:outline-none">
        {step === "people" && <PeopleStep split={split} update={update} onNext={() => go("bill")} />}
        {step === "bill" && (
          <BillStep
            split={split}
            update={update}
            photos={photos}
            setPhotos={setPhotos}
            onScanned={() => go("review")}
            onManual={() => go("review")}
          />
        )}
        {step === "review" && <ReviewStep split={split} update={update} onNext={() => go("assign")} />}
        {step === "assign" && <AssignStep split={split} update={update} onNext={() => go("summary")} />}
        {step === "summary" && <SummaryStep split={split} update={update} onDone={done} />}
      </main>

      {showBar && <OwesBar split={split} />}
    </div>
  );
}

