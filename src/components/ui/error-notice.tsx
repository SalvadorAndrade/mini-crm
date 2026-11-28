// Unexpected-error panel for the error boundaries (app/error.tsx, app/app/error.tsx): a plain Spanish explanation, a
// retry that re-renders the segment and a way back to Inicio. Only Next's opaque digest is shown, never the message or
// the stack, so nothing internal reaches the screen.
import { AlertIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

type Props = { title: string; digest?: string; onRetry: () => void };

export function ErrorNotice({ title, digest, onRetry }: Props) {
  return (
    <section role="alert" className="flex items-start gap-3 rounded-control border border-l-4 border-line border-l-error bg-surface p-4">
      <AlertIcon className="mt-0.5 size-5 shrink-0 text-ink" />
      <div className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-muted">
          Puede ser una falla momentánea de conexión. Inténtalo de nuevo; si el problema continúa, avisa al administrador.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={onRetry}>Reintentar</Button>
          {/* A full load: the failed segment and its layout state are discarded. */}
          <a href="/app" className="font-medium text-brand-deep underline underline-offset-4">
            Volver a Inicio
          </a>
        </div>
        {digest && <p className="text-sm text-muted">Código de referencia: {digest}</p>}
      </div>
    </section>
  );
}
