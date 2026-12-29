import type { JobWithProfile } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { jobPublisher, salaryText } from '@/lib/jobs';
import { cn } from '@/lib/utils';
import { useVisitorT } from '@/components/platform/visitor';

export default function JobListItem({ job, onSelect, isSelected }: { job: JobWithProfile; onSelect: (job: JobWithProfile) => void; isSelected: boolean }) {
  const { t, date, label, work } = useVisitorT();
  const facts = [job.location, work(job.employment_type), label(job.seniority_level), salaryText(job, t)].filter(Boolean);
  return (
    <button type="button" aria-pressed={isSelected} onClick={() => onSelect(job)}
      className={cn('block w-full border-b px-4 py-3 text-start hover:bg-accent focus-visible:relative focus-visible:z-10', isSelected && 'bg-accent shadow-[inset_2px_0_0_hsl(var(--foreground))] rtl:shadow-[inset_-2px_0_0_hsl(var(--foreground))]')}>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 break-words text-sm font-medium">{job.title}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{date(job.created_at)}</span>
      </span>
      <span className="mt-0.5 block text-[13px] text-muted-foreground">{t(jobPublisher(job))}</span>
      <span className="mt-1 block text-[13px] text-muted-foreground">{facts.join(' · ')}</span>
      {(job.has_applied || (job.is_external && job.source_name)) && <span className="mt-2 flex flex-wrap gap-1.5">{job.has_applied && <Badge variant="success">{t('You applied')}</Badge>}{job.is_external && job.source_name && <Badge variant="outline">{t('From {source}', { source: job.source_name })}</Badge>}</span>}
    </button>
  );
}
