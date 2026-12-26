"use client";

import {
  BillListIcon as BillListOn,
  HomeAngleIcon as HomeOn,
  SettingsIcon as SettingsOn,
  UsersGroupRoundedIcon as PeopleOn,
} from "@solar-icons/react/bold";
import {
  BillListIcon as BillListOff,
  HomeAngleIcon as HomeOff,
  SettingsIcon as SettingsOff,
  UsersGroupRoundedIcon as PeopleOff,
} from "@solar-icons/react/linear";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

const TABS = [
  { href: "/", label: "Home", on: HomeOn, off: HomeOff },
  { href: "/splits", label: "Splits", on: BillListOn, off: BillListOff },
  { href: "/people", label: "People", on: PeopleOn, off: PeopleOff },
  { href: "/settings", label: "Settings", on: SettingsOn, off: SettingsOff },
] as const;

/** Floating four-tab bar, like a soft pill; the current tab sits in a raised white capsule. Hidden inside the split editor. */
export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(10px,env(safe-area-inset-bottom))]">
      <ul className="mx-auto flex max-w-md items-center gap-1 rounded-[28px] border border-card-border bg-[var(--nav-bg)] p-1.5 shadow-pop backdrop-blur-xl">
        {TABS.map((t) => {
          const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
          const Icon = active ? t.on : t.off;
          return (
            <li key={t.href} className="flex-1">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[22px] text-xs transition-colors",
                  active ? "bg-[var(--nav-pill)] font-semibold text-ink shadow-card" : "font-medium text-ink-3 hover:text-ink",
                )}
              >
                <Icon className={cx("size-6", active && "text-brand-ink")} />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
