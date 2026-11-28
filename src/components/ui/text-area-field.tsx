// Labelled multi-line field with the same border, hint and error treatment as TextField.
import { describedBy, FieldNotes, INPUT_CLASSES } from "./text-field";

type Props = React.ComponentProps<"textarea"> & { label: string; hint?: string; error?: string };

export function TextAreaField({ label, hint, error, id, className = "", rows = 3, ...textarea }: Props) {
  const inputId = id ?? `field-${textarea.name}`;
  return (
    <div className={`flex flex-col gap-1 ${className}`.trim()}>
      <label htmlFor={inputId} className="font-medium text-ink">
        {label}
      </label>
      <textarea id={inputId} rows={rows} aria-describedby={describedBy(inputId, hint, error)} aria-invalid={error ? true : undefined} className={INPUT_CLASSES} {...textarea} />
      <FieldNotes inputId={inputId} hint={hint} error={error} />
    </div>
  );
}
