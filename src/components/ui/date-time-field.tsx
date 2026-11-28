"use client";
// Date and time in Mexico City (D-004-10): a native datetime-local input whose visible hint names the zone, so the
// value means the same whatever the browser's time zone. Sprint 014, T6: optional quick presets («En 3 días»…) that
// fill the same input with a calendar day after today in Mexico City, keeping the typed time; the chosen preset is
// pressed and the value is read back in words. The calendar stays; validation and the stored value do not change.
import { useRef, useState } from "react";
import { CheckIcon } from "@/components/icons";
import { localDateTimeInDays, parseLocalDateTime } from "@/crm/datetime";
import { formatDateTime } from "@/crm/format";
import { TextField } from "./text-field";

type Props = Omit<React.ComponentProps<typeof TextField>, "type" | "hint"> & { hint?: string; presets?: readonly number[] };

const PRESET =
  "inline-flex items-center gap-1 rounded-control border px-3 py-1 text-sm font-medium aria-pressed:border-brand-deep aria-pressed:text-brand-deep";

export function DateTimeField({ hint = "Hora de Ciudad de México.", presets, className = "", ...props }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(String(props.defaultValue ?? ""));
  const [chosen, setChosen] = useState<number | null>(null);
  if (!presets?.length) return <TextField type="datetime-local" hint={hint} className={className} {...props} />;

  const inputId = props.id ?? `field-${props.name}`;
  const selected = parseLocalDateTime(value);
  const choose = (days: number) => {
    const next = localDateTimeInDays(days, new Date(), value.slice(11, 16));
    if (input.current) input.current.value = next;
    setValue(next);
    setChosen(days);
  };
  return (
    <div className={`flex flex-col gap-2 ${className}`.trim()}>
      <TextField
        type="datetime-local"
        hint={hint}
        {...props}
        ref={input}
        onChange={(e) => {
          setValue(e.target.value);
          setChosen(null);
        }}
      />
      <div role="group" aria-label="Accesos rápidos" className="flex flex-wrap gap-2">
        {presets.map((days) => (
          <button
            key={days}
            type="button"
            aria-pressed={chosen === days}
            aria-controls={inputId}
            onClick={() => choose(days)}
            className={`${PRESET} ${chosen === days ? "bg-surface" : "border-line bg-surface text-ink hover:border-muted"}`}
          >
            {chosen === days && <CheckIcon className="size-4" />}
            En {days} días
          </button>
        ))}
      </div>
      <p aria-live="polite" className="text-sm text-muted" data-testid={`${inputId}-selected`}>
        {selected ? (
          <>
            Fecha seleccionada: <span className="font-medium text-ink">{formatDateTime(selected)}</span>
          </>
        ) : null}
      </p>
    </div>
  );
}
