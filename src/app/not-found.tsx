// 404 outside /app (audit 014, T3): the public layout, in Spanish. /app keeps its own not-found inside the shell.
import { AuthCard, TextLink } from "@/components/ui/auth-card";

export default function NotFound() {
  return (
    <AuthCard title="Página no encontrada">
      <p className="text-muted">La dirección no existe o el enlace no es válido.</p>
      <TextLink href="/app">Ir al inicio</TextLink>
    </AuthCard>
  );
}
