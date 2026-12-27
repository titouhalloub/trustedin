import { BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Shown next to the name of a member whose identity was confirmed. */
export function VerifiedMark({ level, className }: { level?: string | null; className?: string }) {
  if (level !== 'verified' && level !== 'premium') return null;
  return (
    <span className="inline-flex shrink-0" title="Identity confirmed">
      <BadgeCheck aria-hidden className={cn('h-4 w-4 text-blue-500', className)} /><span className="sr-only">Identity confirmed</span>
    </span>
  );
}
