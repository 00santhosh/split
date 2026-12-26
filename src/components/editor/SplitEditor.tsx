"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { AppProviders, TitleBar, cx } from "../ui";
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
  // "Type a bill in" from Home: after picking people, go straight to the item list.
  const [manual] = useState(() => params.get("mode") === "manual");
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
      <main className="mx-auto max-w-2xl px-5 py-16 text-center">
        <p className="text-lg font-semibold">This split doesn’t exist any more.</p>
        <Link href="/splits" className="mt-4 inline-flex min-h-11 items-center font-semibold text-brand-ink underline underline-offset-4">
          Back to your splits
        </Link>
      </main>
    );
  }
  if (!split || !step) {
    return <main className="mx-auto max-w-2xl px-5 py-16 text-center text-ink-2" aria-busy="true">Loading…</main>;
  }

  const hasPeople = split.people.length >= 2 && !!split.payerId;
  const enabled: Record<Step, boolean> = {
    people: true,
    bill: hasPeople,
    review: hasPeople,
    assign: hasPeople && split.lines.length > 0,
    summary: hasPeople && split.lines.length > 0,
  };
  const current = STEPS.findIndex((s) => s.key === step);
  const showBar = step === "assign" || step === "summary";
  const done = async () => {
    await flush();
    router.push("/splits");
  };

  return (
    <div className={cx("min-h-dvh", showBar && "pb-24")}>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto max-w-2xl px-3 pt-[env(safe-area-inset-top)]">
          <TitleBar title={split.title} backHref="/" onBack={() => void flush()} />
          <nav aria-label="Steps" className="pb-2">
            <ol className="flex">
              {STEPS.map((s, i) => {
                const isCurrent = i === current;
                const passed = i < current && enabled[s.key];
                return (
                  <li key={s.key} className="relative flex-1">
                    {i > 0 && (
                      <span aria-hidden className={cx("absolute left-0 right-[calc(50%+12px)] top-[19px] h-0.5", i <= current ? "bg-brand" : "bg-line")} />
                    )}
                    {i < STEPS.length - 1 && (
                      <span aria-hidden className={cx("absolute left-[calc(50%+12px)] right-0 top-[19px] h-0.5", i < current ? "bg-brand" : "bg-line")} />
                    )}
                    <button
                      type="button"
                      disabled={!enabled[s.key]}
                      aria-current={isCurrent ? "step" : undefined}
                      onClick={() => go(s.key)}
                      className="relative flex min-h-14 w-full flex-col items-center justify-start gap-1.5 rounded-xl pt-2 disabled:opacity-45"
                    >
                      <span
                        className={cx(
                          "inline-flex size-6 items-center justify-center rounded-full font-display text-xs font-semibold",
                          isCurrent && "bg-brand-2 text-white ring-4 ring-brand-tint-2",
                          passed && "bg-brand text-white",
                          !isCurrent && !passed && "border-[1.5px] border-line-strong bg-surface text-ink-2",
                        )}
                      >
                        {passed ? (
                          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="M6 12.5l4 4 8-9" />
                          </svg>
                        ) : (
                          i + 1
                        )}
                      </span>
                      <span className={cx("text-[11px] leading-none", isCurrent ? "font-semibold text-brand-ink" : "font-medium text-ink-2")}>{s.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      </header>

      <main ref={mainRef} tabIndex={-1} className="mx-auto max-w-2xl px-5 py-5 focus:outline-none">
        {step === "people" && <PeopleStep split={split} update={update} onNext={() => go(manual && split.lines.length === 0 ? "review" : "bill")} />}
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
