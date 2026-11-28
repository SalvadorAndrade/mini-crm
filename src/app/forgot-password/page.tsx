// Password recovery request. Same message for every address; the link leads to /set-password. Also where a failed
// email-link exchange lands (expired, or opened in another browser): the address is confirmed, so a new link is the fix.
import { forgotPasswordAction } from "@/auth/actions";
import { AuthCard, TextLink } from "@/components/ui/auth-card";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const { sent, error } = await searchParams;
  return (
    <AuthCard title="Recuperar contraseña" footer={<TextLink href="/login">Volver</TextLink>}>
      {error === "link" && !sent && (
        <FormMessage tone="error">El enlace caducó o se abrió en otro navegador. Pide uno nuevo aquí y ábrelo en este navegador antes de 5 minutos.</FormMessage>
      )}
      {sent ? (
        <FormMessage tone="status">Si el correo tiene una cuenta, recibirás un enlace para elegir una contraseña nueva. Ábrelo en este navegador antes de 5 minutos.</FormMessage>
      ) : (
        <form action={forgotPasswordAction} className="flex flex-col gap-4">
          <TextField label="Correo" name="email" type="email" autoComplete="email" required />
          <SubmitButton className="w-full">Enviar enlace</SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}
