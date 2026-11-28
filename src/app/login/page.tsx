// Public login page. Markup only changed in Sprint 002: action, field names, messages and redirects are unchanged.
import { redirect } from "next/navigation";
import { loginAction } from "@/auth/actions";
import { getCurrentUser } from "@/auth/guards";
import { AuthCard, TextLink } from "@/components/ui/auth-card";
import { FormMessage } from "@/components/ui/form-message";
import { PasswordField } from "@/components/ui/password-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getCurrentUser()) redirect("/app");
  const { error } = await searchParams;
  return (
    <AuthCard title="Inicia sesión" footer={<TextLink href="/signup">Registrar correo autorizado</TextLink>}>
      {error === "link" && <FormMessage tone="error">El enlace no es válido o ya se usó. Solicita uno nuevo desde el mismo navegador.</FormMessage>}
      {error && error !== "link" && <FormMessage tone="error">Correo o contraseña incorrectos.</FormMessage>}
      <form action={loginAction} className="flex flex-col gap-4">
        <TextField label="Correo" name="email" type="email" autoComplete="username" required />
        <PasswordField label="Contraseña" name="password" autoComplete="current-password" required />
        <SubmitButton className="w-full">Entrar</SubmitButton>
      </form>
      <TextLink href="/forgot-password">Olvidé mi contraseña</TextLink>
    </AuthCard>
  );
}
