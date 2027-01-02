import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Search, SlidersHorizontal, X } from 'lucide-react';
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
  salary_low: { label: 'Lowest salary', compare: (a, b) => (a.salary_min || a.salary_max || Infinity) - (b.salary_min || b.salary_max || Infinity) },
};
const clean = (value: string | null | undefined) => (value || '').trim();
const uniqueSorted = (values: Array<string | null | undefined>) =>
  [...new Set(values.map(clean).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const matches = (value: string | null | undefined, query: string) =>
  !query.trim() || clean(value).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

export default function JobsPage() {
  const { t } = useVisitorT();
  const [jobs, setJobs] = useState<JobWithProfile[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [opened, setOpened] = useState(false);
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [employment, setEmployment] = useState('all');
  const [seniority, setSeniority] = useState('all');
  const [source, setSource] = useState('all');
  const [remote, setRemote] = useState('all');
  const [minimumSalary, setMinimumSalary] = useState('');
  const [salaryCurrency, setSalaryCurrency] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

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

  const suggestions = useMemo(() => {
    const locations = jobs.flatMap(job => {
      const value = clean(job.location);
      return value ? [value, ...value.split(/[,·|]/).map(part => part.trim())] : [];
    });
    return {
      titles: uniqueSorted(jobs.map(job => job.title)),
      locations: uniqueSorted(locations),
    };
  }, [jobs]);

  const options = useMemo(() => ({
    employment: uniqueSorted(jobs.map(job => job.employment_type)),
    seniority: uniqueSorted(jobs.map(job => job.seniority_level)),
    sources: uniqueSorted(jobs.map(job => job.source_name || (job.is_external ? 'External' : 'TrustedIn'))),
    currencies: uniqueSorted(jobs.map(job => job.salary_currency)),
  }), [jobs]);

  const found = useMemo(() => jobs.filter(job => {
    const jobSource = job.source_name || (job.is_external ? 'External' : 'TrustedIn');
    const salary = Number(job.salary_max || job.salary_min || 0);
    const salaryFloor = Number(minimumSalary);
    return matches(job.title, title)
      && matches(job.location, place)
      && (employment === 'all' || clean(job.employment_type) === employment)
      && (seniority === 'all' || clean(job.seniority_level) === seniority)
      && (source === 'all' || jobSource === source)
      && (remote === 'all' || (remote === 'remote' ? /remote|work from home|distributed/i.test(clean(job.employment_type) + ' ' + clean(job.location)) : !/remote|work from home|distributed/i.test(clean(job.employment_type) + ' ' + clean(job.location))))
      && (!minimumSalary || (salaryCurrency !== 'all' && clean(job.salary_currency) === salaryCurrency && salary >= salaryFloor));
  }).sort(SORTS[sort].compare), [jobs, title, place, employment, seniority, source, remote, minimumSalary, salaryCurrency, sort]);

  useEffect(() => { setPage(1); }, [title, place, employment, seniority, source, remote, minimumSalary, sort]);

  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const shown = found.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const selected = found.find(job => job.id === selectedId) || shown[0];
  const activeFilters = !!(title || place || employment !== 'all' || seniority !== 'all' || source !== 'all' || remote !== 'all' || minimumSalary);
  const resetFilters = () => {
    setTitle(''); setPlace(''); setEmployment('all'); setSeniority('all');
    setSource('all'); setRemote('all'); setMinimumSalary(''); setSalaryCurrency('all'); setSort('newest');
  };

  const select = (job: JobWithProfile) => { setSelectedId(job.id); setOpened(true); window.scrollTo({ top: 0 }); };
  const onAppliedChange = (id: number, applied: boolean) => setJobs(list => list.map(job => job.id === id ? { ...job, has_applied: applied } : job));

  return (
    <main className="page">
      <PageHeader title={t('Jobs')} description={state === 'ready' ? t('Jobs found: {n}', { n: found.length }) : undefined} />
      <section aria-label={t('Search and filter jobs')} className={`mb-5 rounded-xl border bg-card p-3 sm:p-4 ${opened ? 'max-lg:hidden' : ''}`}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_180px]">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label={t('Job title')} placeholder={t('Job title')} className="ps-9" list="job-title-suggestions" value={title} onChange={event => setTitle(event.target.value)} />
            <datalist id="job-title-suggestions">{suggestions.titles.map(value => <option key={value} value={value} />)}</datalist>
          </div>
          <div>
            <Input type="search" aria-label={t('Location')} placeholder={t('Location')} list="job-location-suggestions" value={place} onChange={event => setPlace(event.target.value)} />
            <datalist id="job-location-suggestions">{suggestions.locations.map(value => <option key={value} value={value} />)}</datalist>
          </div>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger aria-label={t('Sort jobs')}><SelectValue placeholder={t('Sort by')} /></SelectTrigger>
            <SelectContent>{Object.entries(SORTS).map(([key, item]) => <SelectItem key={key} value={key}>{t(item.label)}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        <div className="mt-3 flex items-center gap-2 text-xs font-medium text-muted-foreground"><SlidersHorizontal className="h-4 w-4" />{t('More filters')}</div>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={employment} onValueChange={setEmployment}>
            <SelectTrigger aria-label={t('Employment type')}><SelectValue placeholder={t('Employment type')} /></SelectTrigger>
            <SelectContent><SelectItem value="all">{t('All employment types')}</SelectItem>{options.employment.map(value => <SelectItem key={value} value={value}>{t(value)}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={seniority} onValueChange={setSeniority}>
            <SelectTrigger aria-label={t('Experience level')}><SelectValue placeholder={t('Experience level')} /></SelectTrigger>
            <SelectContent><SelectItem value="all">{t('All experience levels')}</SelectItem>{options.seniority.map(value => <SelectItem key={value} value={value}>{t(value)}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger aria-label={t('Job source')}><SelectValue placeholder={t('Job source')} /></SelectTrigger>
            <SelectContent><SelectItem value="all">{t('All sources')}</SelectItem>{options.sources.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={remote} onValueChange={setRemote}>
            <SelectTrigger aria-label={t('Work arrangement')}><SelectValue placeholder={t('Work arrangement')} /></SelectTrigger>
            <SelectContent><SelectItem value="all">{t('Any work arrangement')}</SelectItem><SelectItem value="remote">{t('Remote')}</SelectItem><SelectItem value="onsite">{t('On-site / Hybrid')}</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <span className="shrink-0">{t('Minimum salary')}</span>
            <Input aria-label={t('Minimum salary')} type="number" min="0" inputMode="numeric" placeholder="0" className="h-9 w-28" value={minimumSalary} onChange={event => setMinimumSalary(event.target.value)} />
          </label>
          <Select value={salaryCurrency} onValueChange={setSalaryCurrency}>
            <SelectTrigger aria-label={t('Salary currency')} className="w-32"><SelectValue placeholder={t('Currency')} /></SelectTrigger>
            <SelectContent><SelectItem value="all">{t('Choose currency')}</SelectItem>{options.currencies.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
          </Select>
          {activeFilters && <Button type="button" variant="ghost" size="sm" onClick={resetFilters}><X className="me-1 h-4 w-4" />{t('Clear filters')}</Button>}
          <span className="ms-auto text-xs text-muted-foreground">{minimumSalary && salaryCurrency === 'all' ? t('Choose a currency to apply the salary filter') : t('{n} matching jobs', { n: found.length })}</span>
        </div>
      </section>

      {state === 'loading' ? <div role="status" aria-label={t('Loading jobs')} className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]"><Skeleton className="h-96" /><Skeleton className="hidden h-96 lg:block" /></div>
        : state === 'failed' ? <EmptyState title={t('The jobs could not be loaded')} action={<Button variant="outline" onClick={load}>{t('Try again')}</Button>} />
        : !selected ? <EmptyState title={t('No jobs found')}>{jobs.length ? t('Try changing or clearing your filters.') : t('New jobs will appear here.')}</EmptyState>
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
