// Sign-up for allowlisted addresses only (enforced by the Supabase Before User Created hook). Same message for every address.
import { signUpAction } from "@/auth/actions";
import { AuthCard, TextLink } from "@/components/ui/auth-card";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";

export const dynamic = "force-dynamic";

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await searchParams;
  return (
    <AuthCard title="Registro" footer={<TextLink href="/login">Volver</TextLink>}>
      {sent ? (
        <FormMessage tone="status">Si el correo está autorizado, recibirás un enlace para confirmar tu cuenta y elegir tu contraseña. Ábrelo en este navegador antes de 5 minutos.</FormMessage>
      ) : (
        <form action={signUpAction} className="flex flex-col gap-4">
          <TextField label="Correo corporativo" name="email" type="email" autoComplete="email" required />
          <SubmitButton className="w-full">Enviar enlace</SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}
