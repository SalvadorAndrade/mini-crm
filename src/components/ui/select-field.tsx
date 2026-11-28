// Labelled select with the same border, hint and error treatment as TextField.
import { describedBy, FieldNotes, INPUT_CLASSES } from "./text-field";

type Props = React.ComponentProps<"select"> & {
  label: string;
  hint?: string;
  error?: string;
  options: readonly { value: string; label: string }[];
  hideLabel?: boolean;
};

export function SelectField({ label, hint, error, options, id, hideLabel = false, className = "", ...select }: Props) {
  const inputId = id ?? `field-${select.name}`;
  return (
    <div className={`flex flex-col gap-1 ${className}`.trim()}>
      <label htmlFor={inputId} className={hideLabel ? "sr-only" : "font-medium text-ink"}>
        {label}
      </label>
      <select id={inputId} aria-describedby={describedBy(inputId, hint, error)} aria-invalid={error ? true : undefined} className={INPUT_CLASSES} {...select}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldNotes inputId={inputId} hint={hint} error={error} />
    </div>
  );
}
