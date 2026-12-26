import { Suspense } from "react";
import { SplitsPage } from "@/components/SplitsPage";

export const metadata = { title: "Split · your splits" };

export default function Page() {
  return (
    <Suspense fallback={<main className="px-5 py-16 text-center text-ink-2">Loading…</main>}>
      <SplitsPage />
    </Suspense>
  );
}
