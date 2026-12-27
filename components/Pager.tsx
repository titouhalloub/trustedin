import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Previous and next buttons. Leave out `pages` when the total is not known. */
export function Pager({ page, pages, hasNext = pages ? page < pages : false, onPage }: { page: number; pages?: number; hasNext?: boolean; onPage: (page: number) => void }) {
  if (page === 1 && !hasNext) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 pt-4">
      <Button variant="outline" size="sm" disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft className="me-1 h-4 w-4 rtl:rotate-180" />Previous</Button>
      <span className="text-[13px] tabular-nums text-muted-foreground" aria-live="polite">Page {page}{pages ? ` of ${pages}` : ''}</span>
      <Button variant="outline" size="sm" disabled={!hasNext} onClick={() => onPage(page + 1)}>Next<ChevronRight className="ms-1 h-4 w-4 rtl:rotate-180" /></Button>
    </nav>
  );
}
