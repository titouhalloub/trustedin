import { JobWithProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Briefcase, MapPin, DollarSign, Clock, ExternalLink } from 'lucide-react';

const Section = ({ title, content }: { title: string; content: string | null | undefined }) => {
  if (!content) return null;
  return (
    <div>
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      <p className="text-muted-foreground text-sm whitespace-pre-wrap">{content}</p>
    </div>
  );
};

const JobDetails = ({ job }: { job: JobWithProfile }) => {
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
          {job.is_external && job.source_url ? (
            <a
              href={job.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              View original job <ExternalLink className="h-4 w-4" />
            </a>
          ) : (
            <Button className="w-full md:w-auto">Apply Now</Button>
          )}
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
