"use client";
// Error boundary of the public pages and of the authenticated layout itself (when the shell cannot load), inside the
// root layout (audit 014, T3). The retry refreshes the server components as well, as in app/app/error.tsx.
import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { AuthCard } from "@/components/ui/auth-card";
import { ErrorNotice } from "@/components/ui/error-notice";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });
  return (
    <AuthCard title="Algo salió mal">
      <ErrorNotice title="No se pudo cargar la página" digest={error.digest} onRetry={retry} />
    </AuthCard>
  );
}
