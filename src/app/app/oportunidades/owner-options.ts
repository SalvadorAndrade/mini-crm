// Owner choices: «Sin asignar» first, then active users (D-003-6); the viewer is marked.
import type { CurrentUser } from "@/auth/guards";

// A current owner who is no longer active stays visible (and selected) so that submitting does not unassign silently;
// choosing them again is a no-op, any other change is validated on the server.
export function ownerOptions(owners: { id: string; name: string | null }[], viewer: CurrentUser, current?: { id: string | null; name: string | null }) {
  const options = [
    { value: "", label: "Sin asignar" },
    ...owners.map((o) => ({ value: o.id, label: `${o.name ?? o.id}${o.id === viewer.id ? " (yo)" : ""}` })),
  ];
  if (current?.id && !owners.some((o) => o.id === current.id)) options.push({ value: current.id, label: `${current.name ?? current.id} (inactivo)` });
  return options;
}
