// D-002-4: only modules that exist are listed. Reportes joins when implemented.
// `match` lists the path prefixes that mark an item as current (an opportunity detail belongs to the pipeline).
// `adminOnly` items are hidden from `user`; hiding a link is not the barrier, requireAdmin() is (Sprint 012).
import { AdminIcon, ContactsIcon, FollowUpsIcon, HomeIcon, PipelineIcon } from "@/components/icons";

export const NAV_ITEMS = [
  { href: "/app", label: "Inicio", Icon: HomeIcon, match: [], adminOnly: false },
  { href: "/app/pipeline", label: "Pipeline", Icon: PipelineIcon, match: ["/app/pipeline", "/app/oportunidades"], adminOnly: false },
  { href: "/app/seguimientos", label: "Seguimientos", Icon: FollowUpsIcon, match: ["/app/seguimientos"], adminOnly: false },
  { href: "/app/contactos", label: "Contactos", Icon: ContactsIcon, match: ["/app/contactos"], adminOnly: false },
  { href: "/app/admin/usuarios", label: "Administración", Icon: AdminIcon, match: ["/app/admin"], adminOnly: true },
] as const;

export function navItemsFor(isAdmin: boolean) {
  return NAV_ITEMS.filter((item) => isAdmin || !item.adminOnly);
}

export function isCurrent(item: (typeof NAV_ITEMS)[number], pathname: string): boolean {
  return pathname === item.href || item.match.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
