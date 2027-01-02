import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';
import { decodeEntities } from '@/lib/htmlText';
import { JobWithProfile } from '@/lib/types';

const EXTERNAL_JOB_SOURCES = ['jobicy', 'remoteok', 'usajobs', 'djezzy', 'worldbank', 'slb', 'sungrow', 'accor', 'manual'] as const;
const EXTERNAL_JOBS_PER_SOURCE = 100;
// Listings saved before the import decoded every web code still hold some.
const readable = (text: string | null) => text && decodeEntities(text);
// Other tables link jobs to people too, so the join has to name its link.
const JOB = '*, profiles!jobs_recruiter_id_fkey(full_name), organizations(name)';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<JobWithProfile[] | { error: string }>
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const supabase = createServerSupabaseClient({ req, res });

  try {
    const { data: { user } } = await supabase.auth.getUser();
    // The database rules refuse visitors, so the server reads for them: open jobs only, never internal ones.
    const openJobs = user
      ? supabase.from('jobs').select(JOB).eq('status', 'open')
      : createSupabaseAdminClient().from('jobs').select(JOB).eq('status', 'open').eq('internal_only', false);
    const [jobsResult, ...externalResults] = await Promise.all([
      openJobs.order('created_at', { ascending: false }).limit(500),
      ...EXTERNAL_JOB_SOURCES.map(source =>
        supabase
          .from('external_jobs')
          .select('id, title, company_name, location, employment_type, seniority_level, description, salary_min, salary_max, salary_currency, salary_period, published_at, expires_at, source, source_url')
          .eq('status', 'active')
          .eq('source', source)
          .order('published_at', { ascending: false })
          .limit(EXTERNAL_JOBS_PER_SOURCE)
      ),
    ]);

    const { data: jobs, error } = jobsResult;
    if (error) throw error;

    // Imported listings are an extra: if they cannot be read, still show the jobs posted here.
    externalResults.forEach(result => { if (result.error) console.error('External jobs could not be read:', result.error.message); });

    // Fetch a fixed quota per source so a high-volume feed cannot crowd out
    // smaller sources when the combined result set is displayed.
    const externalJobs = externalResults
      .flatMap(result => result.data || [])
      .sort((a, b) => {
        const aDate = a.published_at ? new Date(a.published_at).getTime() : 0;
        const bDate = b.published_at ? new Date(b.published_at).getTime() : 0;
        return bDate - aDate;
      });

    const normalizedExternal: JobWithProfile[] = externalJobs.map((job: any) => ({
      id: -Number(job.id),
      title: decodeEntities(job.title),
      application_method: 'url' as const,
      application_contact: job.source_url,
      location: readable(job.location),
      employment_type: job.employment_type || 'Remote',
      salary_min: job.salary_min === null ? null : Number(job.salary_min),
      salary_max: job.salary_max === null ? null : Number(job.salary_max),
      salary_currency: job.salary_currency,
      description: readable(job.description),
      benefits: null,
      responsibilities: null,
      requirements: null,
      created_at: job.published_at || new Date().toISOString(),
      seniority_level: job.seniority_level || 'Not specified',
      salary_type: job.salary_period || '',
      application_deadline: job.expires_at,
      profiles: null,
      organizations: null,
      job_applications: [],
      is_external: true,
      source_name: job.source === 'jobicy' ? 'Jobicy' : job.source === 'usajobs' ? 'USAJOBS' : job.source === 'remoteok' ? 'Remote OK' : job.source === 'djezzy' ? 'Djezzy' : job.source === 'worldbank' ? 'World Bank Group' : job.source === 'slb' ? 'SLB' : job.source === 'sungrow' ? 'Sungrow' : job.source === 'accor' ? 'Accor' : job.source === 'manual' ? 'TrustedIn' : job.source,
      source_url: job.source_url,
      company_name: readable(job.company_name),
    }));

    // Only the visitor's own applications are sent, never who else applied.
    const applied = new Set<number>();
    if (user) {
      const { data: mine } = await supabase.from('job_applications').select('job_id').eq('candidate_id', user.id).limit(1000);
      mine?.forEach(row => applied.add(Number(row.job_id)));
    }
    const ownJobs = (jobs || []).map((job: any) => ({ ...job, application_contact: user || job.application_method === 'url' ? job.application_contact : null, job_applications: [], has_applied: applied.has(Number(job.id)) }));

    return res.status(200).json([...ownJobs, ...normalizedExternal]);
  } catch (error: any) {
    console.error('Error fetching jobs:', error);
    return res.status(500).json({ error: 'Unable to fetch jobs' });
  }
}
