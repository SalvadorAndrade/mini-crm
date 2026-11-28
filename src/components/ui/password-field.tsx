"use client";
// Password input with a show/hide toggle. The toggle's name ("Mostrar") never contains the field label, so label lookups
// such as getByLabel("Contraseña") keep matching only the input.
import { useState } from "react";
import { EyeIcon, EyeOffIcon } from "@/components/icons";
import { INPUT_CLASSES } from "./text-field";

type Props = Omit<React.ComponentProps<"input">, "type"> & { label: string; hint?: string };

export function PasswordField({ label, hint, id, ...input }: Props) {
  const inputId = id ?? `field-${input.name}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const [visible, setVisible] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="font-medium text-ink">
        {label}
      </label>
      <div className="flex gap-2">
        <input id={inputId} type={visible ? "text" : "password"} aria-describedby={hintId} className={INPUT_CLASSES} {...input} />
        <button
          type="button"
          aria-controls={inputId}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
          className="inline-flex shrink-0 items-center gap-1 rounded-control border border-muted bg-surface px-3 text-sm font-medium text-ink hover:border-ink"
        >
          {visible ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
          Mostrar
        </button>
      </div>
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
