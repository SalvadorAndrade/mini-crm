"use client";
// Expanded/compact preference kept in localStorage (no account data). useSyncExternalStore renders "expanded" on the
// server and on the first client pass, then switches without a hydration mismatch.
import { useSyncExternalStore } from "react";

const KEY = "crm.sidebar";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "compact";
  } catch {
    return false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function setCompact(compact: boolean) {
  try {
    localStorage.setItem(KEY, compact ? "compact" : "expanded");
  } catch {
    // Storage blocked: the choice lasts until the next page load.
  }
  listeners.forEach((l) => l());
}

export function useCompactSidebar(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
