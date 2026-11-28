// 56 px topbar: mobile menu, signed-in user with role, and logout (the existing server action).
import { logoutAction } from "@/auth/actions";
import type { CurrentUser } from "@/auth/guards";
import { ROLE_LABEL } from "@/auth/role-label";
import { BrandLogo } from "@/components/brand-logo";
import { SubmitButton } from "@/components/ui/submit-button";
import { MobileNav } from "./mobile-nav";

export function Topbar({ user }: { user: CurrentUser }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-surface px-4">
      <MobileNav isAdmin={user.role === "admin"} />
      <BrandLogo variant="square" className="size-10 lg:hidden" />
      <p className="hidden font-display font-semibold text-ink-strong sm:block">Mini CRM</p>
      <div className="ml-auto flex min-w-0 items-center gap-3">
        <p className="hidden min-w-0 text-right text-sm leading-tight sm:block">
          <span className="block truncate font-medium text-ink">{user.name ?? user.email}</span>
          <span className="block text-muted">{ROLE_LABEL[user.role]}</span>
        </p>
        <form action={logoutAction}>
          <SubmitButton variant="ghost" className="px-3 text-sm whitespace-nowrap">
            Cerrar sesión
          </SubmitButton>
        </form>
      </div>
    </header>
  );
}
