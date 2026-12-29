import { Rows } from '@/components/motion';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { area, Choice, Loading, Panel, PlatformPage, useApi, useSend, useT } from '@/components/platform/kit';

export default function EmployerPage() {
  const { t, num, label, work } = useT(); const id = useRouter().query.id as string | undefined; const { data, error, reload } = useApi(id ? `/api/v1/employers/${id}` : null); const { run, busy } = useSend(reload);
  const [kind, setKind] = useState('no_reply'); const [detail, setDetail] = useState('');
  if (!data) return <PlatformPage title={t('Employer')}><Loading error={error} /></PlatformPage>;
  const f = data.facts; const share = (n: number, of: number) => (of ? `${num((100 * n) / of, 0)}%` : '–');
  const facts = [[t('Usual time to answer'), f.reply_days === null ? t('Not enough data yet') : t('{n} days', { n: num(f.reply_days) })], [t('Applications answered'), share(f.answered, f.applications)], [t('Jobs that show the pay'), share(f.jobs_with_pay, f.jobs)], [t('Jobs that led to a hire'), share(f.jobs_with_hire, f.jobs)], [t('Complaints we agreed with'), num(f.upheld_complaints)]];
  return (
    <PlatformPage title={data.name} description={t('Counted from what the employer did here, not from what it says about itself.')} actions={<Badge variant={data.checked ? 'success' : 'secondary'}>{data.checked ? t('Checked by Trustedin') : t('Not checked yet')}</Badge>}>
      <dl className="grid gap-px overflow-hidden rounded-md bg-border shadow-card sm:grid-cols-5">{facts.map(([name, value]) => <div key={name} className="bg-card p-4"><dt className="text-[13px] text-muted-foreground">{name}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd></div>)}</dl>
      <Panel title={t('Open jobs')}>{data.jobs.length === 0 ? <p className="text-sm text-muted-foreground">{t('No open jobs right now.')}</p> : <Rows className="divide-y">{data.jobs.map((job: any) => <li key={job.id} className="py-2.5 text-sm"><Link className="font-medium hover:underline" dir="auto" href={`/jobs?job=${job.id}`}>{job.title}</Link><span className="block text-[13px] text-muted-foreground">{[job.location, work(job.employment_type)].filter(Boolean).join(' · ')}</span></li>)}</Rows>}</Panel>
      {data.can_complain && <Panel title={t('Something went wrong?')} text={t('Your report goes to Trustedin, not to the employer. It only counts after a person has checked it.')}><form className="max-w-xl space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run('POST', `/api/v1/employers/${id}`, { kind, detail }, t('Thank you. We will look at it.'))) setDetail(''); }}><Choice label={t('What happened')} value={kind} onChange={setKind} options={['no_reply', 'false_job', 'asked_for_money', 'unfair_treatment', 'other_problem'].map((v) => [v === 'other_problem' ? 'other' : v, label(v)])} /><textarea className={area} dir="auto" required minLength={10} maxLength={2000} aria-label={t('What happened')} value={detail} onChange={(e) => setDetail(e.target.value)} /><Button size="sm" disabled={busy}>{t('Send')}</Button></form></Panel>}
    </PlatformPage>
  );
}
