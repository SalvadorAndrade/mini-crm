"use client";
// Allowlist entry form: email and role. Adding an address does not create the account; its owner signs up (DC-17).
import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import { addUserAction } from "./actions";

const ROLES = [
  { value: "user", label: "Usuario" },
  { value: "admin", label: "Administrador" },
];

export function AddUserForm() {
  const [state, formAction] = useActionState(addUserAction, { email: "", role: "user" });
  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-3 rounded-control border border-line bg-surface shadow-card p-4 sm:p-6" noValidate>
      <h2 className="text-lg font-semibold">Agregar usuario</h2>
      <p className="text-sm text-muted">
        Agrega el correo justo antes de que su dueño se registre en «Crear cuenta». No se envía ninguna invitación.
      </p>
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      {state.added && <FormMessage tone="status">Se agregó {state.added}. Ya puede registrarse.</FormMessage>}
      <TextField
        key={`email-${state.added ?? ""}`}
        label="Correo"
        name="email"
        type="email"
        defaultValue={state.email}
        error={state.error}
        required
        maxLength={254}
        autoComplete="off"
      />
      <SelectField key={`role-${state.added ?? ""}`} label="Rol" name="role" options={ROLES} defaultValue={state.role} />
      <div className="pt-2">
        <SubmitButton>Agregar</SubmitButton>
      </div>
    </form>
  );
}
