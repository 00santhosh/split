import { Suspense } from "react";
import { SplitEditor } from "@/components/editor/SplitEditor";

export const metadata = { title: "Split · edit" };

export default function SplitPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-2xl px-4 py-16 text-center text-ink-2">Loading…</main>}>
      <SplitEditor />
    </Suspense>
  );
}
