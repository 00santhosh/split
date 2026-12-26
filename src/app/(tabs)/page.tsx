import type { Viewport } from "next";
import { HomePage } from "@/components/HomePage";

// Home opens with the purple header, so tint the phone's status bar to match.
export const viewport: Viewport = { themeColor: "#5546d1" };

export default function Home() {
  return <HomePage />;
}
