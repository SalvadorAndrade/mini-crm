// Authenticated layout: sidebar, topbar and the main region. Rendering it is not an authorization check: every page
// under /app still calls requireUser() (via currentUser()).
import type { CurrentUser } from "@/auth/guards";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

export function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <a href="#contenido" className="sr-only z-30 rounded-control bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Saltar al contenido
      </a>
      <Sidebar isAdmin={user.role === "admin"} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={user} />
        <main id="contenido" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
