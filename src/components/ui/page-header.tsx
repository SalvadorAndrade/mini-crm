export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-1">
      <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
      {description && <p className="text-muted">{description}</p>}
      {children}
    </header>
  );
}
