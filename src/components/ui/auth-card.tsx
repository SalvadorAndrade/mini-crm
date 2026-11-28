// Public authentication layout for the CRM: grey page, centred logo, white card with a border (D-002-5: no shadow).
import { BrandLogo } from "@/components/brand-logo";

export function AuthCard({ title, children, footer }: { title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 py-12">
      <BrandLogo className="h-auto w-56 max-w-full" />
      <div className="w-full max-w-sm rounded-control border border-line bg-surface p-6 sm:p-8">
        <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
        <div className="flex flex-col gap-4">{children}</div>
      </div>
      {footer && <div className="flex flex-col items-center gap-2 text-center">{footer}</div>}
    </main>
  );
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="font-medium text-brand-deep underline underline-offset-4 hover:decoration-2">
      {children}
    </a>
  );
}
