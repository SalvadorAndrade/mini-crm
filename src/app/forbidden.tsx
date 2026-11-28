// 403 for a signed-in user without the role a page or action requires (requireAdmin, R-16).
import { AuthCard, TextLink } from "@/components/ui/auth-card";

export default function Forbidden() {
  return (
    <AuthCard title="Sin permiso">
      <p className="text-muted">Tu cuenta no tiene permiso para esta sección.</p>
      <TextLink href="/app">Volver al inicio</TextLink>
    </AuthCard>
  );
}
