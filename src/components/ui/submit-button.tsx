"use client";
// Submit button for server-action forms: disabled while the action runs, label unchanged (tests and screen readers rely on it).
import { useFormStatus } from "react-dom";
import { buttonClasses } from "./button";

export function SubmitButton({ children, variant = "primary", className }: { children: React.ReactNode; variant?: "primary" | "secondary" | "ghost"; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending || undefined} className={buttonClasses(variant, className)}>
      {pending && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
      {children}
    </button>
  );
}
