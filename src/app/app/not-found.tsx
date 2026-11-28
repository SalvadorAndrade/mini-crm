import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <EmptyState title="No encontrado">
      El registro no existe o el enlace no es válido.{" "}
      <Link href="/app" className="font-medium text-brand-deep underline underline-offset-4">
        Volver a Inicio
      </Link>
    </EmptyState>
  );
}
