"use client";
// Mobile navigation (< 1024 px): a modal <dialog> drawer. The browser traps focus, closes it on Escape and returns focus
// to the menu button; clicking the backdrop or a link also closes it.
import { useRef, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { CloseIcon, MenuIcon } from "@/components/icons";
import { NavList } from "./nav-list";

export function MobileNav({ isAdmin }: { isAdmin: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => dialog.current?.close();
  return (
    <>
      <button
        type="button"
        aria-controls="mobile-nav"
        aria-expanded={open}
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
        className="inline-flex items-center gap-2 rounded-control border border-line px-3 py-2 text-sm font-medium text-ink lg:hidden"
      >
        <MenuIcon />
        Menú
      </button>
      <dialog
        ref={dialog}
        id="mobile-nav"
        aria-label="Menú"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
        className="m-0 h-full max-h-none w-[280px] max-w-[85vw] border-r border-line bg-surface p-0 text-ink backdrop:bg-ink-strong/50"
      >
        <div className="flex h-14 items-center justify-between border-b border-line px-4">
          <BrandLogo className="h-auto w-32" />
          <button type="button" onClick={close} className="inline-flex items-center gap-1 rounded-control px-2 py-1 text-sm font-medium whitespace-nowrap text-ink">
            <CloseIcon />
            Cerrar menú
          </button>
        </div>
        <nav aria-label="Principal" className="px-3 py-4">
          <NavList isAdmin={isAdmin} onNavigate={close} />
        </nav>
      </dialog>
    </>
  );
}
