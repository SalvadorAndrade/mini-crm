"use client";
// One Kanban column with its own «Cargar más» (keyset cursor, sprint-003.md §3.2.1). Cards are appended and
// de-duplicated by id; focus moves to the first new card. The page re-renders after a move, which resets the column.
import { useEffect, useRef, useState, useTransition } from "react";
import { buttonClasses } from "@/components/ui/button";
import type { Card, ColumnPage } from "@/crm/opportunities";
import { STAGE_LABELS, type OpenStage } from "@/crm/rules";
import { loadMoreAction } from "../oportunidades/actions";
import { OpportunityCard } from "./opportunity-card";

export function PipelineColumn({ stage, owner, initial }: { stage: OpenStage; owner: string; initial: ColumnPage }) {
  const [cards, setCards] = useState<Card[]>(initial.cards);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [total, setTotal] = useState(initial.total);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const focusIndex = useRef<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const headingId = `col-${stage}`;

  useEffect(() => {
    if (focusIndex.current === null) return;
    list.current?.querySelectorAll<HTMLAnchorElement>("li > a")[focusIndex.current]?.focus();
    focusIndex.current = null;
  }, [cards]);

  function loadMore() {
    if (!cursor) return;
    startTransition(async () => {
      const page = await loadMoreAction(stage, owner, cursor);
      if (!page) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setCards((current) => {
        const seen = new Set(current.map((c) => c.id));
        const fresh = page.cards.filter((c) => !seen.has(c.id));
        focusIndex.current = fresh.length ? current.length : null;
        return [...current, ...fresh];
      });
      setCursor(page.nextCursor);
      setTotal(page.total);
    });
  }

  return (
    <section aria-labelledby={headingId} data-stage={stage} className="flex min-w-0 flex-col gap-3">
      <h2 id={headingId} className="text-lg font-semibold">
        {STAGE_LABELS[stage]} <span className="font-sans text-base font-normal text-muted tabular-nums">({total})</span>
      </h2>
      {cards.length === 0 ? (
        <p className="rounded-control border border-dashed border-muted bg-surface p-3 text-muted">Sin oportunidades en esta etapa.</p>
      ) : (
        <ol ref={list} className="flex flex-col gap-3">
          {cards.map((card) => (
            <OpportunityCard key={card.id} card={card} owner={owner} />
          ))}
        </ol>
      )}
      <p className="text-sm text-muted tabular-nums" aria-live="polite" data-testid={`count-${stage}`}>
        Mostrando {cards.length} de {total}
      </p>
      {failed && <p className="text-sm text-ink">No se pudieron cargar más. Recarga la página.</p>}
      {cursor && (
        <button type="button" onClick={loadMore} disabled={pending} aria-busy={pending || undefined} className={buttonClasses("ghost", "self-start text-sm")}>
          {pending && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
          Cargar más
        </button>
      )}
    </section>
  );
}
