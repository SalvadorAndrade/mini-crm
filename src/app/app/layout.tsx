import { AppShell } from "@/components/shell/app-shell";
import { currentUser } from "./current-user";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell user={await currentUser()}>{children}</AppShell>;
}
