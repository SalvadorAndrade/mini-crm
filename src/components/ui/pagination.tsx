// Previous / next links for server-paginated lists; the current query string is preserved by the caller's hrefFor.
import { buttonClasses } from "./button";

export function Pagination({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Paginación" className="mt-4 flex items-center justify-between gap-3">
      {page > 1 ? (
        <a href={hrefFor(page - 1)} className={buttonClasses("ghost", "text-sm")}>
          « Anterior
        </a>
      ) : (
        <span />
      )}
      <p className="text-sm text-muted">
        Página {page} de {pages}
      </p>
      {page < pages ? (
        <a href={hrefFor(page + 1)} className={buttonClasses("ghost", "text-sm")}>
          Siguiente »
        </a>
      ) : (
        <span />
      )}
    </nav>
  );
}
