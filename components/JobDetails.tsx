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
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const action = applyAction(job);

  if (action.kind === 'none') return <p className="text-sm text-muted-foreground">The employer has not added a working way to apply yet.</p>;
  if (action.kind !== 'platform') {
    return (
      <Button asChild className="w-full md:w-auto">
        <a href={action.href} {...(action.kind === 'link' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
          {job.is_external ? 'View original job' : action.kind === 'email' ? 'Apply by email' : 'Apply on the employer’s site'}
          <ExternalLink className="ms-2 h-4 w-4" />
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
    if (!response?.ok) return toast({ variant: 'destructive', title: 'That did not work', description: answer?.error || 'Please try again.' });
    onAppliedChange?.(job.id, answer.applied);
    toast(answer.applied
      ? { title: 'Application sent', description: 'The recruiter can now see your Trustedin profile.' }
      : { title: 'Application withdrawn' });
  };

  if (job.has_applied) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="h-4 w-4 text-success" /> You applied to this job</span>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => send('DELETE')}>Withdraw</Button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <Button className="w-full md:w-auto" disabled={busy} onClick={() => send('POST')}>
        {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}Apply with your profile
      </Button>
      <p className="text-xs text-muted-foreground">Your Trustedin profile is shared with the recruiter.</p>
    </div>
  );
};

const JobDetails = ({ job, onAppliedChange }: JobDetailsProps) => {
  const [reporting, setReporting] = useState(false);
  const salary = salaryText(job);
  const publisher = jobPublisher(job);
  const facts = [
    { icon: MapPin, text: job.location }, { icon: Briefcase, text: [job.employment_type, job.seniority_level].filter(Boolean).join(' · ') },
    { icon: Banknote, text: salary }, { icon: Clock, text: job.application_deadline && `Apply by ${new Date(job.application_deadline).toLocaleDateString()}` },
  ].filter((fact) => fact.text);

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle className="break-words text-xl">{job.title}</CardTitle>
        <CardDescription>{publisher} · {new Date(job.created_at).toLocaleDateString()}{job.is_external && ` · Listed on ${job.source_name}`}</CardDescription>
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 pt-2 text-[13px] text-muted-foreground">
          {facts.map(({ icon: Icon, text }) => <li key={String(text)} className="flex items-center gap-1.5"><Icon aria-hidden className="h-4 w-4" />{text}</li>)}
        </ul>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-3 border-b pb-6">
          <ApplyControls job={job} onAppliedChange={onAppliedChange} />
          <button type="button" className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => setReporting(true)}>Report this job</button>
          {job.organization_id && !job.is_external && <Link href={`/employers/${job.organization_id}/facts`} className="ms-4 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">Facts about this employer</Link>}
          <ReportDialog target={reporting ? { type: 'job', id: job.id, label: 'this job' } : null} onClose={() => setReporting(false)} />
        </div>
        {!job.is_external && <JobFit jobId={job.id} />}
        <Section title={job.is_external ? "Summary" : "About the job"} content={job.description} />
        <Section title="Responsibilities" content={job.responsibilities} />
        <Section title="Requirements" content={job.requirements} />
        <Section title="Benefits" content={job.benefits} />
        {job.is_external && job.source_name && (
          <p className="text-xs text-muted-foreground">Originally published on {job.source_name}. Apply through the original listing.</p>
        )}
        {job.is_external && job.source_name === 'USAJOBS' && (
          <p className="text-xs text-muted-foreground">U.S. federal vacancies may have citizenship, residency, or hiring-path restrictions. Check eligibility in the official announcement. Trustedin is not affiliated with or endorsed by the U.S. Office of Personnel Management.</p>
        )}
      </CardContent>
    </Card>
  );
};

export default JobDetails;
