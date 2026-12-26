import type { NextApiRequest, NextApiResponse } from 'next';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

const JOBICY_API = 'https://jobicy.com/api/jobs';
const JOBICY_STATUS_API = 'https://jobicy.com/api/jobs/status';
const PAGE_SIZE = 100;
const MAX_FEED_PAGES = 5;
const SOURCE = 'Jobicy';

type JobicyJob = {
  id: number | string;
  url: string;
  jobTitle: string;
  companyName?: string;
  jobGeo?: string;
  jobType?: string[];
  jobLevel?: string;
  jobExcerpt?: string;
  pubDate?: string;
  expiryDate?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
};

type JobicyResponse = {
  success?: boolean;
  error?: string;
  jobs?: JobicyJob[];
  nextCursor?: string | null;
};

function plainText(html: string | undefined): string | null {
  if (!html) return null;
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|br)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .trim()
    .slice(0, 50000) || null;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'TrustedIn-ExternalJobs/1.0' },
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) {
    const retryAfter = response.headers.get('Retry-After');
    throw new Error(`Jobicy request failed: HTTP ${response.status}${retryAfter ? ` (retry after ${retryAfter}s)` : ''}`);
  }
  return response.json() as Promise<T>;
}

function normalize(job: JobicyJob) {
  const sourceJobId = String(job.id);
  if (!sourceJobId || !job.url || !/^https?:\/\//i.test(job.url) || !job.jobTitle) return null;

  return {
    source: 'jobicy',
    source_job_id: sourceJobId,
    source_url: job.url,
    title: job.jobTitle.trim().slice(0, 500),
    company_name: job.companyName?.trim().slice(0, 300) || null,
    location: job.jobGeo?.trim().slice(0, 300) || 'Remote',
    employment_type: Array.isArray(job.jobType) ? job.jobType.join(', ').slice(0, 200) : null,
    seniority_level: job.jobLevel?.trim().slice(0, 100) || null,
    // Public Jobicy access permits summaries, but not republishing full descriptions on duplicate job pages.
    description: plainText(job.jobExcerpt)?.slice(0, 1500) || null,
    salary_min: job.salaryMin ?? null,
    salary_max: job.salaryMax ?? null,
    salary_currency: job.salaryCurrency ?? null,
    salary_period: job.salaryPeriod ?? null,
    published_at: job.pubDate || null,
    expires_at: job.expiryDate || null,
    status: 'active',
    last_seen_at: new Date().toISOString(),
    last_checked_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    raw_payload: { ...job, jobDescription: undefined },
  };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const supabase = createSupabaseAdminClient();
    const collected: ReturnType<typeof normalize>[] = [];
    let cursor: string | null = null;

    for (let page = 0; page < MAX_FEED_PAGES; page += 1) {
      const params = new URLSearchParams({ count: String(PAGE_SIZE) });
      if (cursor) params.set('cursor', cursor);
      const payload = await fetchJson<JobicyResponse>(`${JOBICY_API}?${params.toString()}`);
      if (payload.success === false) throw new Error(payload.error || 'Jobicy returned an unsuccessful response');
      for (const job of payload.jobs || []) {
        const row = normalize(job);
        if (row) collected.push(row);
      }
      cursor = payload.nextCursor || null;
      if (!cursor) break;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    let upserted = 0;
    if (collected.length) {
      const { data, error } = await supabase
        .from('external_jobs')
        .upsert(collected, { onConflict: 'source,source_job_id' })
        .select('id');
      if (error) throw error;
      upserted = data?.length || 0;
    }

    // Reconcile older records that have fallen outside Jobicy's seven-day discovery feed.
    const { data: stored, error: storedError } = await supabase
      .from('external_jobs')
      .select('id, source_job_id')
      .eq('source', 'jobicy')
      .eq('status', 'active')
      .limit(500);
    if (storedError) throw storedError;

    let statusChecked = 0;
    let closed = 0;
    for (let offset = 0; offset < (stored || []).length; offset += 100) {
      const batch = (stored || []).slice(offset, offset + 100);
      if (!batch.length) continue;
      const ids = batch.map(row => row.source_job_id).filter(id => /^\d+$/.test(id));
      if (!ids.length) continue;
      const statusPayload = await fetchJson<{ jobs?: { id: number | string; status: string }[] }>(
        `${JOBICY_STATUS_API}?ids=${encodeURIComponent(ids.join(','))}`
      );
      for (const item of statusPayload.jobs || []) {
        const row = batch.find(candidate => candidate.source_job_id === String(item.id));
        if (!row) continue;
        statusChecked += 1;
        if (item.status === 'closed') {
          const { error } = await supabase.from('external_jobs').update({
            status: 'expired',
            last_checked_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }).eq('id', row.id);
          if (error) throw error;
          closed += 1;
        } else if (item.status === 'unknown') {
          const { error } = await supabase.from('external_jobs').update({
            status: 'needs_review',
            last_checked_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }).eq('id', row.id);
          if (error) throw error;
        } else if (item.status === 'active') {
          await supabase.from('external_jobs').update({
            last_checked_at: new Date().toISOString(),
          }).eq('id', row.id);
        }
      }
    }

    return res.status(200).json({
      success: true,
      source: SOURCE,
      received: collected.length,
      upserted,
      statusChecked,
      closed,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[external-jobs-sync] Jobicy sync failed:', error);
    return res.status(502).json({
      error: error instanceof Error ? error.message : 'External jobs sync failed',
    });
  }
}
