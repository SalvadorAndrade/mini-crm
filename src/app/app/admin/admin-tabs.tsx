// Sections of Administración (Sprint 012). The pages themselves enforce requireAdmin(); these are only links.
import { TabLinks } from "@/components/ui/tab-links";

export function AdminTabs({ current }: { current: "usuarios" | "compras" | "eventos" }) {
  return (
    <TabLinks
      label="Administración"
      tabs={[
        { href: "/app/admin/usuarios", label: "Usuarios", current: current === "usuarios" },
        { href: "/app/admin/compras", label: "Compras por validar", current: current === "compras" },
        { href: "/app/admin/eventos", label: "Eventos de integración", current: current === "eventos" },
      ]}
    />
  );
}
