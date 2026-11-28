// Reached from the confirmation (or recovery) email link: the owner of the address chooses the password here.
import { redirect } from "next/navigation";
import { setPasswordAction } from "@/auth/actions";
import { getAuthIdentity } from "@/auth/guards";
import { AuthCard } from "@/components/ui/auth-card";
import { FormMessage } from "@/components/ui/form-message";
import { PasswordField } from "@/components/ui/password-field";
import { SubmitButton } from "@/components/ui/submit-button";

export const dynamic = "force-dynamic";

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await getAuthIdentity())) redirect("/login");
  const { error } = await searchParams;
  return (
    <AuthCard title="Elige tu contraseña">
      {error === "retry" && <FormMessage tone="error">No se pudo completar el cambio. Vuelve a intentarlo.</FormMessage>}
      {error && error !== "retry" && <FormMessage tone="error">La contraseña debe tener al menos 12 caracteres y no ser débil.</FormMessage>}
      <form action={setPasswordAction} className="flex flex-col gap-4">
        <PasswordField label="Contraseña nueva" name="password" autoComplete="new-password" minLength={12} required hint="Al menos 12 caracteres." />
        <SubmitButton className="w-full">Guardar</SubmitButton>
      </form>
    </AuthCard>
  );
}
