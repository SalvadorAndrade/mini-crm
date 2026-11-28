"use client";
// Desktop sidebar (≥ 1024 px): 220 px expanded with the horizontal logo, 60 px compact with the square mark.
import { BrandLogo } from "@/components/brand-logo";
import { CollapseIcon, ExpandIcon } from "@/components/icons";
import { NavList } from "./nav-list";
import { setCompact, useCompactSidebar } from "./sidebar-preference";

export function Sidebar({ isAdmin }: { isAdmin: boolean }) {
  const compact = useCompactSidebar();
  return (
    <aside
      data-testid="sidebar"
      data-compact={compact}
      className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface lg:flex ${compact ? "w-[60px]" : "w-[220px]"}`}
    >
      <div className={`flex h-14 items-center border-b border-line ${compact ? "justify-center px-2" : "px-4"}`}>
        {compact ? <BrandLogo variant="square" className="size-10" /> : <BrandLogo className="h-auto w-40" />}
      </div>
      <nav id="sidebar-nav" aria-label="Principal" className={`flex-1 py-4 ${compact ? "px-2" : "px-3"}`}>
        <NavList isAdmin={isAdmin} compact={compact} />
      </nav>
      <div className={`border-t border-line py-3 ${compact ? "px-2" : "px-3"}`}>
        <button
          type="button"
          aria-controls="sidebar-nav"
          aria-expanded={!compact}
          onClick={() => setCompact(!compact)}
          className={`flex w-full items-center gap-3 rounded-control px-3 py-2 text-sm font-medium text-muted hover:bg-page hover:text-ink ${compact ? "justify-center" : ""}`}
        >
          {compact ? <ExpandIcon /> : <CollapseIcon />}
          <span className={compact ? "sr-only" : ""}>{compact ? "Expandir menú" : "Compactar menú"}</span>
        </button>
      </div>
    </aside>
  );
}
