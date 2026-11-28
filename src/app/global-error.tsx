"use client";
// Last-resort boundary, when the root layout itself fails: it replaces <html>, so it brings its own document and the
// global styles (audit 014, T3). The fonts of the root layout are not available here; the CSS stacks fall back. With
// the whole document gone, the retry is a full reload.
import "./globals.css";
import { ErrorNotice } from "@/components/ui/error-notice";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="es">
      <body className="min-h-screen">
        <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
          <ErrorNotice title="No se pudo cargar el Mini CRM" digest={error.digest} onRetry={() => window.location.reload()} />
        </main>
      </body>
    </html>
  );
}
