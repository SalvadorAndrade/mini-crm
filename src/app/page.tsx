// Neutral public page (D-001-2): brand and a way in, no internal references or technical links.
// If Supabase sends an email link back to the Site URL root instead of /auth/confirm (redirect URL not listed in the
// project), the PKCE code or the error lands here: it is forwarded, alone, to /auth/confirm, which handles both.
import { redirect } from "next/navigation";
import { AuthCard, TextLink } from "@/components/ui/auth-card";
import { emailLinkForward } from "@/auth/email-link";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const target = emailLinkForward(await searchParams);
  if (target) redirect(target);
  return (
    <AuthCard title="Mini CRM">
      <p className="text-muted">Acceso restringido al equipo.</p>
      <TextLink href="/login">Iniciar sesión</TextLink>
    </AuthCard>
  );
}
