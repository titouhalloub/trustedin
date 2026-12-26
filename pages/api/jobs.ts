import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import type { NextApiRequest, NextApiResponse } from 'next';
import { JobWithProfile } from '@/lib/types';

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
    const [{ data: jobs, error }, { data: externalJobs, error: externalError }] = await Promise.all([
      supabase
        .from('jobs')
        .select('*, profiles(full_name), organizations(name), job_applications(candidate_id)')
        .eq('status', 'open')
        .order('created_at', { ascending: false }),
      supabase
        .from('external_jobs')
        .select('id, title, company_name, location, employment_type, seniority_level, description, salary_min, salary_max, salary_currency, salary_period, published_at, expires_at, source, source_url')
        .eq('status', 'active')
        .order('published_at', { ascending: false })
        .limit(300),
    ]);

    if (error) throw error;
    if (externalError) throw externalError;

    const normalizedExternal: JobWithProfile[] = (externalJobs || []).map((job: any) => ({
      id: -Number(job.id),
      title: job.title,
      application_method: 'url' as const,
      application_contact: job.source_url,
      location: job.location,
      employment_type: job.employment_type || 'Remote',
      salary_min: job.salary_min === null ? null : Number(job.salary_min),
      salary_max: job.salary_max === null ? null : Number(job.salary_max),
      salary_currency: job.salary_currency,
      description: job.description,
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
      source_name: job.source === 'jobicy' ? 'Jobicy' : job.source === 'usajobs' ? 'USAJOBS' : job.source === 'remoteok' ? 'Remote OK' : job.source,
      source_url: job.source_url,
      company_name: job.company_name,
    }));

    return res.status(200).json([...(jobs || []), ...normalizedExternal]);
  } catch (error: any) {
    console.error('Error fetching jobs:', error);
    return res.status(500).json({ error: error.message || 'Unable to fetch jobs' });
  }
}
