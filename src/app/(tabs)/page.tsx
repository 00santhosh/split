import type { Viewport } from "next";
import { HomePage } from "@/components/HomePage";

// Home opens with the purple header, so tint the phone's status bar to match.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#4d2796" },
    { media: "(prefers-color-scheme: dark)", color: "#3b1d78" },
  ],
};

export default function Home() {
  return <HomePage />;
}
