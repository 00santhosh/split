import { BottomNav } from "@/components/BottomNav";

/** Main screens share the bottom navigation. The split editor lives outside this group, so it has none. */
export default function TabsLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      {children}
      <BottomNav />
    </>
  );
}
