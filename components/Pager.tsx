import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useT } from '@/components/platform/kit';
import { Button } from '@/components/ui/button';

/** Previous and next buttons. Leave out `pages` when the total is not known. */
export function Pager({ page, pages, hasNext = pages ? page < pages : false, onPage }: { page: number; pages?: number; hasNext?: boolean; onPage: (page: number) => void }) {
  const { t } = useT();
  if (page === 1 && !hasNext) return null;
  return (
    <nav aria-label={t('Pages')} className="flex items-center justify-between gap-3 pt-4">
      <Button variant="outline" size="sm" disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft className="me-1 h-4 w-4 rtl:rotate-180" />{t('Previous')}</Button>
      <span className="text-[13px] tabular-nums text-muted-foreground" aria-live="polite">{pages ? t('Page {page} of {pages}', { page, pages }) : t('Page {page}', { page })}</span>
      <Button variant="outline" size="sm" disabled={!hasNext} onClick={() => onPage(page + 1)}>{t('Next')}<ChevronRight className="ms-1 h-4 w-4 rtl:rotate-180" /></Button>
    </nav>
  );
}
