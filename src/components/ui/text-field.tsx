// Labelled input with optional hint and error.
import { AlertIcon } from "@/components/icons";
// D-002-8: the field border uses muted (4.8:1 on white) instead of the 1.2:1 line colour.
export const INPUT_CLASSES =
  "w-full rounded-control border border-muted bg-surface px-3 py-2 text-base text-ink placeholder:text-muted aria-invalid:border-error";

type Props = React.ComponentProps<"input"> & { label: string; hint?: string; error?: string };

/** Hint and error ids for aria-describedby; the error is announced with the field and marks it invalid. */
export function describedBy(inputId: string, hint?: string, error?: string) {
  const ids = [hint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(" ");
  return ids || undefined;
}

export function FieldNotes({ inputId, hint, error }: { inputId: string; hint?: string; error?: string }) {
  return (
    <>
      {hint && (
        <p id={`${inputId}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${inputId}-error`} className="flex items-start gap-1 text-sm font-medium text-ink">
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </>
  );
}

export function TextField({ label, hint, error, id, className = "", ...input }: Props) {
  const inputId = id ?? `field-${input.name}`;
  return (
    <div className={`flex flex-col gap-1 ${className}`.trim()}>
      <label htmlFor={inputId} className="font-medium text-ink">
        {label}
      </label>
      <input id={inputId} aria-describedby={describedBy(inputId, hint, error)} aria-invalid={error ? true : undefined} className={INPUT_CLASSES} {...input} />
      <FieldNotes inputId={inputId} hint={hint} error={error} />
    </div>
  );
}
