import Link from 'next/link';
import { JobFit } from '@/components/platform/JobFit';
import { useState } from 'react';
import { JobWithProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ReportDialog } from '@/components/ReportDialog';
import { useToast } from '@/components/ui/use-toast';
import { applyAction, jobPublisher, salaryText } from '@/lib/jobs';
import { Briefcase, CheckCircle2, MapPin, Banknote, Clock, ExternalLink, Loader2 } from 'lucide-react';
import { useVisitorT } from '@/components/platform/visitor';

interface JobDetailsProps {
  job: JobWithProfile;
  onAppliedChange?: (jobId: number, applied: boolean) => void;
}

const Section = ({ title, content }: { title: string; content: string | null | undefined }) => {
  if (!content) return null;
  return (
    <div>
      <h3 className="mb-1 text-base font-semibold">{title}</h3>
      <p dir="auto" className="whitespace-pre-wrap break-words text-sm leading-6">{content}</p>
    </div>
  );
};

const ApplyControls = ({ job, onAppliedChange }: JobDetailsProps) => {
  const { t } = useVisitorT();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const action = applyAction(job);

  if (action.kind === 'none') return <p className="text-sm text-muted-foreground">{t('The employer has not added a working way to apply yet.')}</p>;
  if (action.kind !== 'platform') {
    return (
      <Button asChild className="w-full sm:w-auto">
        <a href={action.href} {...(action.kind === 'link' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
          {job.is_external ? t('View original job') : action.kind === 'email' ? t('Apply by email') : t('Apply on the employer’s site')}
          <ExternalLink className="ms-2 h-4 w-4 rtl:-scale-x-100" />
        </a>
      </Button>
    );
  }

  const send = async (method: 'POST' | 'DELETE') => {
    setBusy(true);
    const response = await fetch('/api/jobs/apply', {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId: job.id }),
    }).catch(() => null);
    const answer = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) return toast({ variant: 'destructive', title: t('That did not work'), description: t(answer?.error || 'Please try again.') });
    onAppliedChange?.(job.id, answer.applied);
    toast(answer.applied
      ? { title: t('Application sent'), description: t('The recruiter can now see your Trustedin profile.') }
      : { title: t('Application withdrawn') });
  };

  if (job.has_applied) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="h-4 w-4 text-success" /> {t('You applied to this job')}</span>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => send('DELETE')}>{t('Withdraw')}</Button>
      </div>
    );
  }
  return (
    <div className="w-full space-y-2">
      <Button className="w-full sm:w-auto" disabled={busy} onClick={() => send('POST')}>
        {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}{t('Apply with your profile')}
      </Button>
      <p className="text-xs text-muted-foreground">{t('Your Trustedin profile is shared with the recruiter.')}</p>
    </div>
  );
};

const JobDetails = ({ job, onAppliedChange }: JobDetailsProps) => {
  const { t, date, label, work } = useVisitorT();
  const [reporting, setReporting] = useState(false);
  const salary = salaryText(job, t);
  const publisher = t(jobPublisher(job));
  const facts = [
    { icon: MapPin, text: job.location }, { icon: Briefcase, text: [work(job.employment_type), label(job.seniority_level)].filter(Boolean).join(' · ') },
    { icon: Banknote, text: salary }, { icon: Clock, text: job.application_deadline && t('Apply by {date}', { date: date(job.application_deadline) }) },
  ].filter((fact) => fact.text);

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle className="break-words text-xl">{job.title}</CardTitle>
        <CardDescription><bdi>{publisher}</bdi> · {date(job.created_at)}{job.is_external && job.source_name && ` · ${t('Listed on {source}', { source: job.source_name })}`}</CardDescription>
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 pt-2 text-[13px] text-muted-foreground">
          {facts.map(({ icon: Icon, text }) => <li key={String(text)} className="flex items-center gap-1.5"><Icon aria-hidden className="h-4 w-4" />{text}</li>)}
        </ul>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b pb-6">
          <ApplyControls job={job} onAppliedChange={onAppliedChange} />
          <button type="button" className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => setReporting(true)}>{t('Report this job')}</button>
          {job.organization_id && !job.is_external && <Link href={`/employers/${job.organization_id}/facts`} className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">{t('Facts about this employer')}</Link>}
          <ReportDialog target={reporting ? { type: 'job', id: job.id, label: t('this job') } : null} onClose={() => setReporting(false)} />
        </div>
        {!job.is_external && <JobFit jobId={job.id} />}
        <Section title={job.is_external ? t('Summary') : t('About the job')} content={job.description} />
        <Section title={t('Responsibilities')} content={job.responsibilities} />
        <Section title={t('Requirements')} content={job.requirements} />
        <Section title={t('Benefits')} content={job.benefits} />
        {job.is_external && job.source_name && (
          <p className="text-xs text-muted-foreground">{t('Originally published on {source}. Apply through the original listing.', { source: job.source_name })}</p>
        )}
        {job.is_external && job.source_name === 'USAJOBS' && (
          <p className="text-xs text-muted-foreground">{t('U.S. federal vacancies may have citizenship, residency, or hiring-path restrictions. Check eligibility in the official announcement. Trustedin is not affiliated with or endorsed by the U.S. Office of Personnel Management.')}</p>
        )}
      </CardContent>
    </Card>
  );
};

export default JobDetails;
