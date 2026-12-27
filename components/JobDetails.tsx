import { useState } from 'react';
import { JobWithProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ReportDialog } from '@/components/ReportDialog';
import { useToast } from '@/components/ui/use-toast';
import { applyAction } from '@/lib/jobs';
import { Briefcase, CheckCircle2, MapPin, DollarSign, Clock, ExternalLink, Loader2 } from 'lucide-react';

interface JobDetailsProps {
  job: JobWithProfile;
  onAppliedChange?: (jobId: number, applied: boolean) => void;
}

const Section = ({ title, content }: { title: string; content: string | null | undefined }) => {
  if (!content) return null;
  return (
    <div>
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      <p className="text-muted-foreground text-sm whitespace-pre-wrap">{content}</p>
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
          <ExternalLink className="ml-2 h-4 w-4" />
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
      ? { title: 'Application sent', description: 'The recruiter can now see your TrustedIn profile.' }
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
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Apply with your profile
      </Button>
      <p className="text-xs text-muted-foreground">Your TrustedIn profile is shared with the recruiter.</p>
    </div>
  );
};

const JobDetails = ({ job, onAppliedChange }: JobDetailsProps) => {
  const [reporting, setReporting] = useState(false);
  const formatSalary = () => {
    if (!job.salary_min && !job.salary_max) return null;
    const min = job.salary_min ? `${job.salary_min.toLocaleString()} ` : '';
    const max = job.salary_max ? `${job.salary_max.toLocaleString()}` : '';
    const range = [min, max].filter(Boolean).join(' - ');
    return `${range} ${job.salary_currency?.toUpperCase() || ''} ${job.salary_type || ''}`;
  };

  const publisher = job.is_external
    ? job.company_name || job.source_name || 'External employer'
    : job.organizations?.name || job.profiles?.full_name || 'A Recruiter';

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle className="text-2xl">{job.title}</CardTitle>
        <CardDescription>
          {job.is_external ? `At ${publisher} · Source: ${job.source_name}` : `Posted by ${publisher}`} on {new Date(job.created_at).toLocaleDateString()}
        </CardDescription>
        <div className="flex flex-wrap gap-2 pt-2">
          {job.is_external && <Badge variant="outline">External opportunity</Badge>}
          {job.location && <Badge variant="secondary" className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {job.location}</Badge>}
          {job.employment_type && <Badge variant="secondary" className="flex items-center gap-1"><Briefcase className="h-3 w-3" /> {job.employment_type}</Badge>}
          {job.seniority_level && <Badge variant="secondary">{job.seniority_level}</Badge>}
          {formatSalary() && <Badge variant="secondary" className="flex items-center gap-1"><DollarSign className="h-3 w-3" /> {formatSalary()}</Badge>}
          {job.application_deadline && <Badge variant="secondary" className="flex items-center gap-1"><Clock className="h-3 w-3" /> Apply by {new Date(job.application_deadline).toLocaleDateString()}</Badge>}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <ApplyControls job={job} onAppliedChange={onAppliedChange} />
          <button type="button" className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={() => setReporting(true)}>Report this job</button>
          <ReportDialog target={reporting ? { type: 'job', id: job.id, label: 'this job' } : null} onClose={() => setReporting(false)} />
        </div>
        <Section title={job.is_external ? "Job summary" : "Job Description"} content={job.description} />
        <Section title="Responsibilities" content={job.responsibilities} />
        <Section title="Requirements" content={job.requirements} />
        <Section title="Benefits" content={job.benefits} />
        {job.is_external && job.source_name && (
          <p className="text-xs text-muted-foreground">Originally published on {job.source_name}. Apply through the original listing.</p>
        )}
        {job.is_external && job.source_name === 'USAJOBS' && (
          <p className="text-xs text-muted-foreground">U.S. federal vacancies may have citizenship, residency, or hiring-path restrictions. Check eligibility in the official announcement. TrustedIn is not affiliated with or endorsed by the U.S. Office of Personnel Management.</p>
        )}
      </CardContent>
    </Card>
  );
};

export default JobDetails;
