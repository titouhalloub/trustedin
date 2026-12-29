import { BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useVisitorT } from '@/components/platform/visitor';

/** Shown next to the name of a member whose identity was confirmed. */
export function VerifiedMark({ level, className }: { level?: string | null; className?: string }) {
  const { t } = useVisitorT();
  if (level !== 'verified' && level !== 'premium') return null;
  return (
    <span className="inline-flex shrink-0" title={t('Identity confirmed')}>
      <BadgeCheck aria-hidden className={cn('h-4 w-4 text-blue-500', className)} /><span className="sr-only">{t('Identity confirmed')}</span>
    </span>
  );
}
