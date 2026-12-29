import { useState, useEffect } from 'react';
import { useSupabaseClient, useUser } from '@supabase/auth-helpers-react';
import { useT } from '@/components/platform/kit';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { applyAction } from '@/lib/jobs';
import { Loader2 } from 'lucide-react';

interface Project {
  id: number;
  name: string;
}

interface Organization {
  id: number;
  name: string;
  role: string;
  customer_status: string;
}

interface Job {
  id: number;
  title: string;
  description: string;
  location: string | null;
  status: 'draft' | 'open' | 'closed' | 'archived';
  employment_type?: 'full-time' | 'part-time' | 'contract' | 'internship' | 'freelance';
  seniority_level?: 'junior' | 'mid-level' | 'senior' | 'lead' | 'director';
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  salary_type?: 'annual' | 'monthly' | 'hourly';
  responsibilities?: string | null;
  requirements?: string | null;
  benefits?: string | null;
  application_deadline?: string | null;
  application_method?: 'url' | 'email' | 'platform';
  application_contact?: string | null;
  project_id?: number | null;
  organization_id?: number | null;
}

interface JobFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void; // Callback to refresh the job list
  job?: Job | null;
}

export const JobFormModal = ({ isOpen, onClose, onSave, job }: JobFormModalProps) => {
  const { t, lang, dir } = useT();
  const supabase = useSupabaseClient();
  const user = useUser();
  const { toast } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState<'draft' | 'open' | 'closed' | 'archived'>('open');
  const [employmentType, setEmploymentType] = useState<Job['employment_type']>('full-time');
  const [seniorityLevel, setSeniorityLevel] = useState<Job['seniority_level']>('mid-level');
  const [salaryMin, setSalaryMin] = useState<number | ''>('');
  const [salaryMax, setSalaryMax] = useState<number | ''>('');
  const [salaryCurrency, setSalaryCurrency] = useState('USD');
  const [salaryType, setSalaryType] = useState<Job['salary_type']>('annual');
  const [responsibilities, setResponsibilities] = useState('');
  const [requirements, setRequirements] = useState('');
  const [benefits, setBenefits] = useState('');
  const [applicationMethod, setApplicationMethod] = useState<Job['application_method']>('platform');
  const [applicationContact, setApplicationContact] = useState('');
  const [projectId, setProjectId] = useState<number | ''>('');
  const [isLoading, setIsLoading] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState<number | ''>('');


  useEffect(() => {
    const fetchOrganizations = async () => {
      const response = await fetch('/api/org/mine');
      if (!response.ok) return;
      const data: Organization[] = await response.json();
      const customers = data.filter((o) => o.customer_status === 'active' && (o.role === 'owner' || o.role === 'recruiter'));
      setOrganizations(customers);
      if (!job && customers.length > 0) setOrganizationId(customers[0].id);
    };

    const fetchProjects = async () => {
      if (!user) return;
      const { data, error } = await supabase
        .from('recruiter_projects')
        .select('id, name')
        .eq('recruiter_id', user.id)
        .eq('status', 'active');

      if (data) setProjects(data);
    };

    if (isOpen) {
      fetchOrganizations();
      fetchProjects();
    }

    if (job) {
      setTitle(job.title);
      setDescription(job.description);
      setLocation(job.location || '');
      setStatus(job.status);
      setEmploymentType(job.employment_type || 'full-time');
      setSeniorityLevel(job.seniority_level || 'mid-level');
      setSalaryMin(job.salary_min || '');
      setSalaryMax(job.salary_max || '');
      setSalaryCurrency(job.salary_currency || 'USD');
      setSalaryType(job.salary_type || 'annual');
      setResponsibilities(job.responsibilities || '');
      setRequirements(job.requirements || '');
      setBenefits(job.benefits || '');
      setApplicationMethod(job.application_method || 'platform');
      setApplicationContact(job.application_contact || '');
      setProjectId(job.project_id || '');
      setOrganizationId(job.organization_id || '');
    } else {
      // Reset for new job
      setTitle('');
      setDescription('');
      setLocation('');
      setStatus('open');
      setEmploymentType('full-time');
      setSeniorityLevel('mid-level');
      setSalaryMin('');
      setSalaryMax('');
      setSalaryCurrency('USD');
      setSalaryType('annual');
      setResponsibilities('');
      setRequirements('');
      setBenefits('');
      setApplicationMethod('platform');
      setApplicationContact('');
      setProjectId('');
      setOrganizationId('');
    }
  }, [job, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (applicationMethod !== 'platform' && applyAction({ title, application_method: applicationMethod, application_contact: applicationContact }).kind === 'none') {
      toast({ variant: 'destructive', title: t('Check how candidates apply'), description: t(applicationMethod === 'email' ? 'Enter a valid email address.' : 'Enter a full web address that starts with https://') });
      return;
    }
    if (salaryMin && salaryMax && salaryMin > salaryMax) {
      toast({ variant: 'destructive', title: t('Check the salary'), description: t('The minimum is higher than the maximum.') });
      return;
    }
    setIsLoading(true);

    const jobData = { title, description, location, status, organization_id: organizationId || null, employment_type: employmentType, seniority_level: seniorityLevel, salary_min: salaryMin || null, salary_max: salaryMax || null, salary_currency: salaryCurrency, salary_type: salaryType, responsibilities, requirements, benefits, application_method: applicationMethod, application_contact: applicationContact, project_id: projectId || null };
    let error;

    if (job) {
      // Update existing job
      const { error: updateError } = await supabase.from('jobs').update(jobData).eq('id', job.id);
      error = updateError;
    } else {
      // Create new job
      const { error: insertError } = await supabase.from('jobs').insert({ ...jobData, recruiter_id: user.id });
      error = insertError;
    }

    setIsLoading(false);

    if (error) {
      toast({ title: t('Error saving job'), description: error.message, variant: 'destructive' });
    } else {
      toast({ title: t('Saved.') });
      onSave(); // Trigger refresh
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent lang={lang} dir={dir} className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{t(job ? 'Edit job' : 'Create a new job')}</DialogTitle>
            <DialogDescription>{t('Fill in the details for your job posting.')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <Card>
              <CardHeader><CardTitle>{t('Core Details')}</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {organizations.length > 0 && <div className="space-y-2 md:col-span-2"><Label htmlFor="organizationId">{t('Publishing organization')}</Label>
                  <Select value={organizationId.toString()} onValueChange={(v) => setOrganizationId(v === 'personal' ? '' : Number(v))}>
                    <SelectTrigger id="organizationId"><SelectValue placeholder={t('Choose an organization')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="personal">{t('Personal listing')}</SelectItem>
                      {organizations.filter(o => o.role === 'owner' || o.role === 'recruiter').map(o => <SelectItem key={o.id} value={o.id.toString()}>{o.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>}
                <div className="space-y-2 md:col-span-2"><Label htmlFor="projectId">{t('Project (Optional)')}</Label>
                  <Select value={projectId?.toString()} onValueChange={(v) => setProjectId(v === 'none' ? '' : (v ? Number(v) : ''))}>
                    <SelectTrigger id="projectId"><SelectValue placeholder={t('Assign to a project')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('No Project')}</SelectItem>
                      {projects.map(p => (
                        <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label htmlFor="title">{t('Job Title')}</Label><Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
                <div className="space-y-2"><Label htmlFor="location">{t('Location')}</Label><Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t('e.g., San Francisco, CA or Remote')} /></div>
                <div className="space-y-2"><Label htmlFor="employmentType">{t('Employment Type')}</Label>
                  <Select value={employmentType} onValueChange={(v) => setEmploymentType(v as Job['employment_type'])}>
                    <SelectTrigger id="employmentType"><SelectValue placeholder={t('Select type')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="full-time">{t('Full-time')}</SelectItem>
                      <SelectItem value="part-time">{t('Part-time')}</SelectItem>
                      <SelectItem value="contract">{t('Contract work')}</SelectItem>
                      <SelectItem value="internship">{t('Internship')}</SelectItem>
                      <SelectItem value="freelance">{t('Freelance')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label htmlFor="seniorityLevel">{t('Seniority Level')}</Label>
                  <Select value={seniorityLevel} onValueChange={(v) => setSeniorityLevel(v as Job['seniority_level'])}>
                    <SelectTrigger id="seniorityLevel"><SelectValue placeholder={t('Select level')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="junior">{t('Junior')}</SelectItem>
                      <SelectItem value="mid-level">{t('Mid-level')}</SelectItem>
                      <SelectItem value="senior">{t('Senior')}</SelectItem>
                      <SelectItem value="lead">{t('Lead')}</SelectItem>
                      <SelectItem value="director">{t('Director / Executive')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>{t('Compensation')}</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-2"><Label htmlFor="salaryMin">{t('Min Salary')}</Label><Input id="salaryMin" type="number" value={salaryMin} onChange={(e) => setSalaryMin(e.target.value === '' ? '' : Number(e.target.value))} placeholder={t('e.g., 80000')} /></div>
                <div className="space-y-2"><Label htmlFor="salaryMax">{t('Max Salary')}</Label><Input id="salaryMax" type="number" value={salaryMax} onChange={(e) => setSalaryMax(e.target.value === '' ? '' : Number(e.target.value))} placeholder={t('e.g., 120000')} /></div>
                <div className="space-y-2"><Label htmlFor="salaryCurrency">{t('Currency')}</Label><Input id="salaryCurrency" value={salaryCurrency} onChange={(e) => setSalaryCurrency(e.target.value)} placeholder={t('e.g., USD')} /></div>
                <div className="space-y-2"><Label htmlFor="salaryType">{t('Salary Type')}</Label>
                  <Select value={salaryType} onValueChange={(v) => setSalaryType(v as Job['salary_type'])}>
                    <SelectTrigger id="salaryType"><SelectValue placeholder={t('Select type')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="annual">{t('Annual')}</SelectItem>
                      <SelectItem value="monthly">{t('Monthly')}</SelectItem>
                      <SelectItem value="hourly">{t('Hourly')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>{t('Job Content')}</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2"><Label htmlFor="description">{t('Job Description')}</Label><Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} required rows={6} placeholder={t('Provide a general overview of the role.')} /></div>
                <div className="space-y-2"><Label htmlFor="responsibilities">{t('Responsibilities')}</Label><Textarea id="responsibilities" value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} rows={4} placeholder={t('List key responsibilities...')} /></div>
                <div className="space-y-2"><Label htmlFor="requirements">{t('Requirements / Qualifications')}</Label><Textarea id="requirements" value={requirements} onChange={(e) => setRequirements(e.target.value)} rows={4} placeholder={t('List necessary qualifications...')} /></div>
                <div className="space-y-2"><Label htmlFor="benefits">{t('Benefits / Perks')}</Label><Textarea id="benefits" value={benefits} onChange={(e) => setBenefits(e.target.value)} rows={3} placeholder={t('What do you offer?')} /></div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>{t('Application & Settings')}</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2"><Label htmlFor="applicationMethod">{t('Application Method')}</Label>
                  <Select value={applicationMethod} onValueChange={(v) => setApplicationMethod(v as Job['application_method'])}>
                    <SelectTrigger id="applicationMethod"><SelectValue placeholder={t('Select method')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="platform">{t('Apply on Trustedin')}</SelectItem>
                      <SelectItem value="url">{t('External URL')}</SelectItem>
                      <SelectItem value="email">{t('Email')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {applicationMethod !== 'platform' && <div className="space-y-2"><Label htmlFor="applicationContact">{t('Application URL or Email')}</Label><Input id="applicationContact" value={applicationContact} onChange={(e) => setApplicationContact(e.target.value)} placeholder={t('https://... or jobs@...')} /></div>}
              </CardContent>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t">
                <div className="space-y-2"><Label htmlFor="status">{t('Job Status')}</Label>
                  <Select value={status} onValueChange={(value) => setStatus(value as 'draft' | 'open' | 'closed' | 'archived')}>
                    <SelectTrigger id="status"><SelectValue placeholder={t('Select status')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">{t('Draft')}</SelectItem>
                      <SelectItem value="open">{t('Open (Visible to candidates)')}</SelectItem>
                      <SelectItem value="closed">{t('Closed')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{t('Cancel')}</Button></DialogClose>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {t(job ? 'Save changes' : 'Create job')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};