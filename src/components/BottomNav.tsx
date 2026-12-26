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

/** Four-tab bar along the bottom of the main screens. Hidden inside the split editor. */
export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="nav-surface fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-line-strong pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-2xl items-end px-3 pt-2 pb-2">
        {TABS.map((t) => {
          const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
          const Icon = active ? t.on : t.off;
          return (
            <li key={t.href} className="flex-1">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs",
                  active ? "font-semibold text-brand-ink" : "font-medium text-ink-3 hover:text-ink",
                )}
              >
                <Icon className="size-7" />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
