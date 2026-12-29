import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import JobDetails from '@/components/JobDetails';
import JobListItem from '@/components/JobListItem';
import { EmptyState, PageHeader } from '@/components/PageHeader';
import { Enter } from '@/components/motion';
import { Pager } from '@/components/Pager';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import type { JobWithProfile } from '@/lib/types';
import { useVisitorT } from '@/components/platform/visitor';

const PER_PAGE = 10;
const time = (job: JobWithProfile) => new Date(job.created_at).getTime();
const SORTS: Record<string, { label: string; compare: (a: JobWithProfile, b: JobWithProfile) => number }> = {
  newest: { label: 'Newest first', compare: (a, b) => time(b) - time(a) },
  oldest: { label: 'Oldest first', compare: (a, b) => time(a) - time(b) },
  salary_high: { label: 'Highest salary', compare: (a, b) => (b.salary_max || b.salary_min || 0) - (a.salary_max || a.salary_min || 0) },
  // Jobs without a salary go last instead of looking like the lowest pay.
  salary_low: { label: 'Lowest salary', compare: (a, b) => (a.salary_min || a.salary_max || Infinity) - (b.salary_min || b.salary_max || Infinity) || 0 },
};

export default function JobsPage() {
  const { t } = useVisitorT();
  const [jobs, setJobs] = useState<JobWithProfile[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [opened, setOpened] = useState(false); // phones show the list or one job
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  // A link such as /jobs?job=12 opens that job.
  useEffect(() => {
    const wanted = Number(new URLSearchParams(window.location.search).get('job'));
    if (wanted) { setSelectedId(wanted); setOpened(true); }
  }, []);

  const load = async () => {
    setState('loading');
    const response = await fetch('/api/jobs').catch(() => null);
    const data = response?.ok ? await response.json().catch(() => null) : null;
    setJobs(Array.isArray(data) ? data : []);
    setState(Array.isArray(data) ? 'ready' : 'failed');
  };
  useEffect(() => { load(); }, []);

  const found = useMemo(() => {
    const has = (value: string | null | undefined, text: string) => !text.trim() || !!value?.toLowerCase().includes(text.trim().toLowerCase());
    return jobs.filter((job) => has(job.title, title) && has(job.location, place)).sort(SORTS[sort].compare);
  }, [jobs, title, place, sort]);

  useEffect(() => { setPage(1); }, [title, place, sort]);

  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const shown = found.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const selected = found.find((job) => job.id === selectedId) || shown[0];

  const select = (job: JobWithProfile) => { setSelectedId(job.id); setOpened(true); window.scrollTo({ top: 0 }); };
  const onAppliedChange = (id: number, applied: boolean) => setJobs((list) => list.map((job) => (job.id === id ? { ...job, has_applied: applied } : job)));

  return (
    <main className="page">
      <PageHeader title={t('Jobs')} description={state === 'ready' ? t('Jobs found: {n}', { n: found.length }) : undefined} />
      <div className={`mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_180px] ${opened ? 'max-lg:hidden' : ''}`}>
        <div className="relative"><Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input type="search" aria-label={t('Job title')} placeholder={t('Job title')} className="ps-9" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <Input type="search" aria-label={t('Location')} placeholder={t('Location')} value={place} onChange={(e) => setPlace(e.target.value)} />
        <Select value={sort} onValueChange={setSort}><SelectTrigger aria-label={t('Order')}><SelectValue /></SelectTrigger><SelectContent>{Object.entries(SORTS).map(([key, { label }]) => <SelectItem key={key} value={key}>{t(label)}</SelectItem>)}</SelectContent></Select>
      </div>

      {state === 'loading' ? <div role="status" aria-label={t('Loading jobs')} className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]"><Skeleton className="h-96" /><Skeleton className="hidden h-96 lg:block" /></div>
        : state === 'failed' ? <EmptyState title={t('The jobs could not be loaded')} action={<Button variant="outline" onClick={load}>{t('Try again')}</Button>} />
        : !selected ? <EmptyState title={t('No jobs found')}>{jobs.length ? t('Try another title or location.') : t('New jobs will appear here.')}</EmptyState>
        : (
          <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
            <section aria-label={t('Job list')} className={opened ? 'max-lg:hidden' : ''}>
              <Card className="overflow-hidden">{shown.map((job, index) => <Enter key={job.id} index={index}><JobListItem job={job} isSelected={job.id === selected.id} onSelect={select} /></Enter>)}</Card>
              <Pager page={page} pages={pages} onPage={setPage} />
            </section>
            <section aria-label={t('Selected job')} className={`min-w-0 lg:sticky lg:top-20 ${opened ? '' : 'max-lg:hidden'}`}>
              <Button variant="ghost" size="sm" className="mb-3 -ms-2 lg:hidden" onClick={() => setOpened(false)}><ArrowLeft className="me-1 h-4 w-4 rtl:rotate-180" />{t('All jobs')}</Button>
              <Enter key={selected.id}><JobDetails job={selected} onAppliedChange={onAppliedChange} /></Enter>
            </section>
          </div>
        )}
    </main>
  );
}
