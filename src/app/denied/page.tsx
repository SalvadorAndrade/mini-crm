// Generic denial page: never reveals the reason (auth-email-allowlist §3).
import { AuthCard, TextLink } from "@/components/ui/auth-card";

export default function DeniedPage() {
  return (
    <AuthCard title="Acceso denegado">
      <p className="text-muted">No es posible acceder con esta cuenta.</p>
      <TextLink href="/login">Volver</TextLink>
    </AuthCard>
  );
}
