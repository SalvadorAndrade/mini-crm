// Return point of the email links (Supabase default templates, PKCE). Supabase verifies the link and redirects here with
// `code`, or with `error_code` when the link expired or was already used. GET only renders a button: the POST (server
// action, Origin-checked by Next) exchanges the code and opens a short email-link session.
import { confirmEmailLinkAction } from "@/auth/actions";
import { AuthCard, TextLink } from "@/components/ui/auth-card";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

export const dynamic = "force-dynamic";

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ code?: string; error_code?: string }> }) {
  const { code = "", error_code: errorCode } = await searchParams;
  return (
    <AuthCard title="Confirmar acceso">
      {code && !errorCode ? (
        <>
          <p className="text-muted">Pulsa el botón para continuar y elegir tu contraseña.</p>
          <form action={confirmEmailLinkAction}>
            <input type="hidden" name="code" value={code} />
            <SubmitButton className="w-full">Continuar</SubmitButton>
          </form>
        </>
      ) : (
        <>
          <FormMessage tone="error">El enlace no es válido, caducó o ya se usó. Pide uno nuevo y ábrelo en este navegador antes de 5 minutos.</FormMessage>
          <TextLink href="/forgot-password">Solicitar un enlace nuevo</TextLink>
        </>
      )}
    </AuthCard>
  );
}
