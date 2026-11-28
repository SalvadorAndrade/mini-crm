// Usuarios (Sprint 012, R-16): allowlist entries with role, state and link, add an address, activate or deactivate.
// Admins only (requireAdmin → 403 for a `user`). Roles are not changed here; nobody can act on their own account.
import { Suspense } from "react";
import { requireAdmin } from "@/auth/guards";
import { ROLE_LABEL } from "@/auth/role-label";
import { listUsers, type AdminUserRow } from "@/auth/users";
import { FormMessage } from "@/components/ui/form-message";
import { PageHeader } from "@/components/ui/page-header";
import { SkeletonRegion, TableSkeleton } from "@/components/ui/skeleton";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatDateTime } from "@/crm/format";
import { getDb } from "@/db/client";
import { setUserActiveAction } from "./actions";
import { AdminTabs } from "../admin-tabs";
import { AddUserForm } from "./add-user-form";

export const dynamic = "force-dynamic";

type Search = Promise<{ aviso?: string | string[] }>;

// Fixed texts only, nothing from the URL is echoed.
const NOTICES: Record<string, { tone: "status" | "error"; text: string }> = {
  activado: { tone: "status", text: "Usuario activado: puede volver a entrar." },
  desactivado: { tone: "status", text: "Usuario desactivado: pierde el acceso desde su siguiente petición." },
  self: { tone: "error", text: "No puedes desactivar tu propia cuenta." },
  last_admin: { tone: "error", text: "Debe quedar al menos un administrador activo." },
  not_found: { tone: "error", text: "El usuario ya no existe." },
  forbidden: { tone: "error", text: "Tu cuenta ya no tiene permiso para administrar usuarios." },
  invalido: { tone: "error", text: "No se pudo identificar el usuario. Recarga la página." },
};

function StateLabel({ row }: { row: AdminUserRow }) {
  return (
    <span className="flex flex-col">
      <span className="font-medium">{row.active ? "Activo" : "Inactivo"}</span>
      <span className="text-sm text-muted">{row.linked ? "Registrado" : "Pendiente de registro"}</span>
    </span>
  );
}

function ToggleButton({ row, self }: { row: AdminUserRow; self: boolean }) {
  if (self) return <span className="text-sm text-muted">Tu cuenta</span>;
  return (
    <form action={setUserActiveAction}>
      <input type="hidden" name="id" value={row.id} />
      <input type="hidden" name="active" value={row.active ? "false" : "true"} />
      <SubmitButton variant={row.active ? "ghost" : "secondary"} className="px-3 py-1 text-sm">
        {row.active ? "Desactivar" : "Activar"}
        <span className="sr-only"> {row.email}</span>
      </SubmitButton>
    </form>
  );
}

export default async function UsersPage({ searchParams }: { searchParams: Search }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const notice = NOTICES[Array.isArray(sp.aviso) ? (sp.aviso[0] ?? "") : (sp.aviso ?? "")];

  return (
    <>
      <PageHeader title="Usuarios" description="Quién puede entrar al CRM. Desactivar a alguien le quita el acceso de inmediato; reactivarlo se lo devuelve." />
      <AdminTabs current="usuarios" />
      {notice && (
        <div className="mb-4">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
        </div>
      )}
      {/* T10: requireAdmin() ran above, so the skeleton never reaches a `user` (403). */}
      <Suspense
        fallback={
          <SkeletonRegion label="Cargando usuarios" className="mb-8">
            <TableSkeleton columns={6} rows={4} />
          </SkeletonRegion>
        }
      >
        <UserList adminId={admin.id} />
      </Suspense>
      <AddUserForm />
    </>
  );
}

async function UserList({ adminId }: { adminId: string }) {
  const rows = await listUsers(await getDb());
  return (
    <section aria-labelledby="lista-usuarios" className="mb-8">
      <h2 id="lista-usuarios" className="sr-only">
        Lista de usuarios
      </h2>
      <table className="hidden w-full border-collapse overflow-hidden rounded-control border border-line bg-surface shadow-card text-sm md:table">
        <thead>
          <tr className="border-b border-line text-left">
            <th scope="col" className="p-2 font-semibold">Correo</th>
            <th scope="col" className="p-2 font-semibold">Nombre</th>
            <th scope="col" className="p-2 font-semibold">Rol</th>
            <th scope="col" className="p-2 font-semibold">Estado</th>
            <th scope="col" className="p-2 font-semibold">Alta</th>
            <th scope="col" className="p-2 font-semibold">
              <span className="sr-only">Acción</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-line last:border-0" data-user-email={row.email} data-active={row.active}>
              <td className="p-2 break-all">{row.email}</td>
              <td className="p-2">{row.name ?? "—"}</td>
              <td className="p-2">{ROLE_LABEL[row.role]}</td>
              <td className="p-2">
                <StateLabel row={row} />
              </td>
              <td className="p-2 tabular-nums">{formatDateTime(row.createdAt)}</td>
              <td className="p-2 text-right">
                <ToggleButton row={row} self={row.id === adminId} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-col gap-2 rounded-control border border-line bg-surface shadow-card p-3">
            <p className="font-medium break-all">{row.email}</p>
            <p className="text-sm text-muted">
              {ROLE_LABEL[row.role]}
              {row.name ? ` · ${row.name}` : ""}
            </p>
            <StateLabel row={row} />
            <ToggleButton row={row} self={row.id === adminId} />
          </li>
        ))}
      </ul>
    </section>
  );
}
