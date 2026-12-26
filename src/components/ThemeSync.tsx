"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { applyTheme, readThemePref } from "@/lib/theme";

const LIGHT_BAR = "#f6f6fb";
const DARK_BAR = "#0f0e17";
const HOME_BAR = { light: "#5546d1", dark: "#3a2ea6" };

/**
 * Keeps the theme right after the first paint: follows the phone when set to "Same as phone",
 * and tints the browser / status bar to match the page.
 */
export function ThemeSync() {
  const path = usePathname();

  useEffect(() => {
    const paintBar = () => {
      const dark = document.documentElement.getAttribute("data-theme") === "dark";
      const color = path === "/" ? HOME_BAR[dark ? "dark" : "light"] : dark ? DARK_BAR : LIGHT_BAR;
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", color));
    };
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystem = () => {
      if (readThemePref() === "system") applyTheme("system");
    };
    paintBar();
    mq.addEventListener("change", onSystem);
    window.addEventListener("split-theme", paintBar);
    return () => {
      mq.removeEventListener("change", onSystem);
      window.removeEventListener("split-theme", paintBar);
    };
  }, [path]);

  return null;
}
