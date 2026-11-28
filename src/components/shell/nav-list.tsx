"use client";
// Navigation links shared by the desktop sidebar and the mobile drawer. In compact mode the label stays in the
// accessible name (visually hidden) and is shown as a tooltip on hover or keyboard focus.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isCurrent, navItemsFor } from "./nav-items";

export function NavList({ isAdmin, compact = false, onNavigate }: { isAdmin: boolean; compact?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-col gap-1">
      {navItemsFor(isAdmin).map((item) => {
        const { href, label, Icon } = item;
        const current = isCurrent(item, pathname);
        return (
          <li key={href} className="group relative">
            <Link
              href={href}
              aria-current={current ? "page" : undefined}
              onClick={onNavigate}
              className={`flex items-center gap-3 rounded-control px-3 py-2 font-medium ${compact ? "justify-center" : ""} ${
                current ? "bg-page text-brand-deep" : "text-ink hover:bg-page"
              }`}
            >
              <Icon className="size-5 shrink-0" />
              <span className={compact ? "sr-only" : ""}>{label}</span>
              {current && <span aria-hidden="true" className="absolute inset-y-1 left-0 w-1 rounded-control bg-brand" />}
            </Link>
            {compact && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-full z-20 ml-2 hidden -translate-y-1/2 rounded-control bg-ink-strong px-2 py-1 text-sm whitespace-nowrap text-surface group-hover:block group-focus-within:block"
              >
                {label}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
