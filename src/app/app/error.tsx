"use client";
// Error boundary of the authenticated pages: the shell stays, the failed page is replaced by a retry (audit 014, T3).
// forbidden() and notFound() are not errors here; they keep their own 403 and 404 pages. reset() alone only re-renders
// on the client, so the retry also refreshes the server components (a failed query runs again).
import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { ErrorNotice } from "@/components/ui/error-notice";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });
  return <ErrorNotice title="No se pudo cargar esta sección" digest={error.digest} onRetry={retry} />;
}
