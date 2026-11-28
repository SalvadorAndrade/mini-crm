// Owner shown with an icon and text; «Sin asignar» uses a dashed icon, not only a colour.
import { UserIcon, UserOffIcon } from "@/components/icons";

export function OwnerLabel({ name }: { name: string | null }) {
  return name ? (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1" title={name}>
      <UserIcon className="size-4 shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-muted">
      <UserOffIcon className="size-4 shrink-0" />
      Sin asignar
    </span>
  );
}
