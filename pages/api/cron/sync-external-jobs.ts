import type { NextApiRequest, NextApiResponse } from 'next';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

const JOBICY_API = 'https://jobicy.com/api/jobs';
const JOBICY_STATUS_API = 'https://jobicy.com/api/jobs/status';
const USAJOBS_API = 'https://data.usajobs.gov/api/Search';
const REMOTEOK_API = 'https://remoteok.com/api';
const SUPABASE_ASHBY_API = 'https://api.ashbyhq.com/posting-api/job-board/supabase';
const DJEZZY_RSS_URL = 'https://djezzy-career.talent-soft.com/handlers/offerRss.ashx?LCID=1036';
const MAX_DJEZZY_JOBS = 200;
const MAX_REMOTEOK_JOBS = 500;
const PAGE_SIZE = 100;
const MAX_FEED_PAGES = 5;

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


type RemoteOkApiItem = {
  id?: string | number;
  epoch?: number;
  date?: string;
  company?: string;
  position?: string;
  location?: string;
  tags?: string[];
  description?: string;
  salary_min?: number;
  salary_max?: number;
  url?: string;
  apply_url?: string;
  verified?: boolean;
};

type RemoteOkSyncResult =
  | { status: 'success'; received: number; upserted: number }
  | { status: 'error'; message: string; received: 0; upserted: 0 };

type SupabaseAshbyJob = {
  id?: string;
  title?: string;
  location?: string;
  department?: string;
  team?: string;
  isListed?: boolean;
  isRemote?: boolean;
  workplaceType?: string;
  employmentType?: string;
  publishedAt?: string;
  jobUrl?: string;
  applyUrl?: string;
  address?: { postalAddress?: { addressCountry?: string } };
};
type SupabaseAshbyResponse = { apiVersion?: string; jobs?: SupabaseAshbyJob[] };
type SupabaseJobsSyncResult =
  | { status: 'success'; received: number; eligible: number; upserted: number; expired: number }
  | { status: 'error'; message: string; received: 0; eligible: 0; upserted: 0; expired: 0 };

type UsaJobsDescriptor = {
  PositionID?: string;
  PositionTitle?: string;
  PositionURI?: string;
  ApplyURI?: string[];
  PositionLocationDisplay?: string;
  PositionLocation?: { LocationName?: string; CountryCode?: string }[];
  OrganizationName?: string;
  DepartmentName?: string;
  PositionSchedule?: { Name?: string }[];
  PositionOfferingType?: { Name?: string }[];
  JobGrade?: { Code?: string }[];
  PositionRemuneration?: {
    MinimumRange?: string;
    MaximumRange?: string;
    RateIntervalCode?: string;
    Description?: string;
  }[];
  PublicationStartDate?: string;
  PositionStartDate?: string;
  PositionEndDate?: string;
  ApplicationCloseDate?: string;
  QualificationSummary?: string;
  PositionFormattedDescription?: { Content?: string; Label?: string }[];
  UserArea?: {
    Details?: {
      JobSummary?: string;
      WhoMayApply?: { Name?: string };
    };
  };
};

type UsaJobsItem = {
  MatchedObjectId?: string;
  MatchedObjectDescriptor?: UsaJobsDescriptor;
};

type UsaJobsResponse = {
  SearchResult?: {
    SearchResultItems?: UsaJobsItem[];
    SearchResultCountAll?: number;
  };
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

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.1',
      'User-Agent': 'TrustedIn-ExternalJobs/1.0 (+https://trustedin.xyz)',
    },
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) {
    const retryAfter = response.headers.get('Retry-After');
    throw new Error(`Djezzy RSS request failed: HTTP ${response.status}${retryAfter ? ` (retry after ${retryAfter}s)` : ''}`);
  }
  return response.text();
}

function decodeXml(value: string): string {
  return value
    .replace(/^<!\[CDATA\[/i, '')
    .replace(/\]\]>$/i, '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .trim();
}

function xmlField(block: string, names: string[]): string | null {
  for (const name of names) {
    const pattern = '<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '\\s*>';
    const match = block.match(new RegExp(pattern, 'i'));
    if (match?.[1]) return decodeXml(match[1]);
  }
  return null;
}

async function fetchJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'TrustedIn-ExternalJobs/1.0', ...headers },
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) {
    const retryAfter = response.headers.get('Retry-After');
    throw new Error(`External jobs request failed: HTTP ${response.status}${retryAfter ? ` (retry after ${retryAfter}s)` : ''}`);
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

function normalizeUsaJob(item: UsaJobsItem) {
  const descriptor = item.MatchedObjectDescriptor;
  if (!descriptor?.PositionTitle) return null;

  const sourceJobId = item.MatchedObjectId || descriptor.PositionID;
  const sourceUrl = descriptor.ApplyURI?.find(url => /^https:\/\//i.test(url))
    || descriptor.PositionURI;
  if (!sourceJobId || !sourceUrl || !/^https:\/\//i.test(sourceUrl)) return null;

  const details = descriptor.UserArea?.Details;
  const eligibility = details?.WhoMayApply?.Name;
  const teaser = descriptor.PositionFormattedDescription?.find(part => part.Label === 'Dynamic Teaser')?.Content;
  const summary = plainText(details?.JobSummary || teaser || descriptor.QualificationSummary);
  const description = [
    eligibility ? `Eligibility: ${eligibility}` : null,
    summary,
  ].filter(Boolean).join('\n\n').slice(0, 1500) || null;
  const remuneration = descriptor.PositionRemuneration?.[0];
  const salaryMin = remuneration?.MinimumRange ? Number(remuneration.MinimumRange) : null;
  const salaryMax = remuneration?.MaximumRange ? Number(remuneration.MaximumRange) : null;
  const schedule = [
    ...(descriptor.PositionSchedule || []).map(value => value.Name).filter(Boolean),
    ...(descriptor.PositionOfferingType || []).map(value => value.Name).filter(Boolean),
  ].join(', ');
  const location = descriptor.PositionLocationDisplay
    || descriptor.PositionLocation?.map(value => value.LocationName).filter(Boolean).join('; ')
    || 'United States';

  return {
    source: 'usajobs',
    source_job_id: String(sourceJobId),
    source_url: sourceUrl,
    title: descriptor.PositionTitle.trim().slice(0, 500),
    company_name: (descriptor.OrganizationName || descriptor.DepartmentName || 'U.S. Federal Government').slice(0, 300),
    location: location.slice(0, 300),
    employment_type: schedule.slice(0, 200) || null,
    seniority_level: descriptor.JobGrade?.map(value => value.Code).filter(Boolean).join(', ').slice(0, 100) || null,
    description,
    salary_min: Number.isFinite(salaryMin) ? salaryMin : null,
    salary_max: Number.isFinite(salaryMax) ? salaryMax : null,
    salary_currency: 'USD',
    salary_period: remuneration?.Description || remuneration?.RateIntervalCode || null,
    published_at: descriptor.PublicationStartDate || descriptor.PositionStartDate || null,
    expires_at: descriptor.ApplicationCloseDate || descriptor.PositionEndDate || null,
    status: 'active',
    last_seen_at: new Date().toISOString(),
    last_checked_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    raw_payload: {
      position_id: descriptor.PositionID || null,
      department: descriptor.DepartmentName || null,
      organization: descriptor.OrganizationName || null,
      eligibility: eligibility || null,
    },
  };
}

type UsaJobsSyncResult =
  | { status: 'skipped'; reason: 'missing_credentials'; received: 0; upserted: 0 }
  | { status: 'success'; received: number; upserted: number }
  | { status: 'error'; message: string; received: 0; upserted: 0 };

async function syncUsaJobs(supabase: ReturnType<typeof createSupabaseAdminClient>): Promise<UsaJobsSyncResult> {
  const apiKey = process.env.USAJOBS_API_KEY;
  const userAgentEmail = process.env.USAJOBS_USER_AGENT_EMAIL;
  if (!apiKey || !userAgentEmail) {
    return { status: 'skipped', reason: 'missing_credentials', received: 0, upserted: 0 };
  }

  const headers = {
    Host: 'data.usajobs.gov',
    'User-Agent': userAgentEmail,
    'Authorization-Key': apiKey,
  };
  const collected: NonNullable<ReturnType<typeof normalizeUsaJob>>[] = [];

  for (let page = 1; page <= MAX_FEED_PAGES; page += 1) {
    const params = new URLSearchParams({
      DatePosted: '60',
      WhoMayApply: 'public',
      Fields: 'Full',
      ResultsPerPage: String(PAGE_SIZE),
      Page: String(page),
    });
    const payload = await fetchJson<UsaJobsResponse>(`${USAJOBS_API}?${params.toString()}`, headers);
    const items = payload.SearchResult?.SearchResultItems || [];
    for (const item of items) {
      const row = normalizeUsaJob(item);
      if (row) collected.push(row);
    }
    const total = payload.SearchResult?.SearchResultCountAll || 0;
    if (!items.length || page * PAGE_SIZE >= total) break;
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

  return { status: 'success', received: collected.length, upserted };
}


function normalizeRemoteOkJob(job: RemoteOkApiItem) {
  if (!job.id || !job.position?.trim()) return null;
  const sourceUrl = job.url || job.apply_url;
  if (!sourceUrl || !/^https:\/\//i.test(sourceUrl)) return null;

  const salaryMin = Number(job.salary_min);
  const salaryMax = Number(job.salary_max);
  const publishedAt = job.date
    || (Number.isFinite(job.epoch) && job.epoch ? new Date(job.epoch * 1000).toISOString() : null);

  return {
    source: 'remoteok',
    source_job_id: String(job.id),
    source_url: sourceUrl,
    title: job.position.trim().slice(0, 500),
    company_name: job.company?.trim().slice(0, 300) || null,
    location: job.location?.trim().slice(0, 300) || 'Remote',
    employment_type: null,
    seniority_level: null,
    // Remote OK permits job-board aggregation with attribution; keep the displayed copy concise.
    description: plainText(job.description)?.slice(0, 1500) || null,
    salary_min: Number.isFinite(salaryMin) && salaryMin > 0 ? salaryMin : null,
    salary_max: Number.isFinite(salaryMax) && salaryMax > 0 ? salaryMax : null,
    salary_currency: null,
    salary_period: null,
    published_at: publishedAt,
    expires_at: null,
    status: 'active',
    last_seen_at: new Date().toISOString(),
    last_checked_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    raw_payload: {
      tags: Array.isArray(job.tags) ? job.tags.slice(0, 30) : [],
      verified: job.verified === true,
    },
  };
}

async function syncRemoteOk(
  supabase: ReturnType<typeof createSupabaseAdminClient>
): Promise<RemoteOkSyncResult> {
  try {
    const feed = await fetchJson<RemoteOkApiItem[]>(REMOTEOK_API);
    const collected = (Array.isArray(feed) ? feed : [])
      .filter(item => item && item.id && item.position)
      .slice(0, MAX_REMOTEOK_JOBS)
      .map(normalizeRemoteOkJob)
      .filter((row): row is NonNullable<ReturnType<typeof normalizeRemoteOkJob>> => Boolean(row));

    let upserted = 0;
    if (collected.length) {
      const { data, error } = await supabase
        .from('external_jobs')
        .upsert(collected, { onConflict: 'source,source_job_id' })
        .select('id');
      if (error) throw error;
      upserted = data?.length || 0;
    }

    return { status: 'success', received: collected.length, upserted };
  } catch (error) {
    console.error('[external-jobs-sync] Remote OK sync failed:', error);
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Remote OK sync failed',
      received: 0,
      upserted: 0,
    };
  }
}


type DjezzySyncResult =
  | { status: 'success'; received: number; upserted: number }
  | { status: 'error'; message: string; received: 0; upserted: 0 };

function normalizeDjezzyItem(item: string) {
  const title = plainText(xmlField(item, ['title']) || undefined);
  const rawLink = xmlField(item, ['link']);
  const guid = xmlField(item, ['guid', 'id']);
  const rawDescription = xmlField(item, ['description', 'content:encoded', 'summary']);
  const rawDate = xmlField(item, ['pubDate', 'published', 'updated', 'dc:date']);
  if (!title || !rawLink) return null;

  let sourceUrl: string;
  try {
    sourceUrl = new URL(rawLink, 'https://djezzy-career.talent-soft.com/').toString();
  } catch {
    return null;
  }
  if (!/^https:\/\//i.test(sourceUrl)) return null;

  const parsedDate = rawDate ? new Date(rawDate) : null;
  const publishedAt = parsedDate && Number.isFinite(parsedDate.getTime())
    ? parsedDate.toISOString()
    : null;
  const sourceJobId = (guid || sourceUrl).trim().slice(0, 500);
  if (!sourceJobId) return null;

  return {
    source: 'djezzy',
    source_job_id: sourceJobId,
    source_url: sourceUrl,
    title: title.trim().slice(0, 500),
    company_name: 'Djezzy',
    location: null,
    employment_type: null,
    seniority_level: null,
    // Keep only a short excerpt and send applicants to the original Djezzy vacancy.
    description: plainText(rawDescription || undefined)?.slice(0, 1500) || null,
    salary_min: null,
    salary_max: null,
    salary_currency: null,
    salary_period: null,
    published_at: publishedAt,
    expires_at: null,
    status: 'active',
    last_seen_at: new Date().toISOString(),
    last_checked_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    raw_payload: { guid: guid || null, feed_date: rawDate || null },
  };
}

async function syncDjezzy(
  supabase: ReturnType<typeof createSupabaseAdminClient>
): Promise<DjezzySyncResult> {
  const xml = await fetchText(DJEZZY_RSS_URL);
  if (!/<(?:rss|rdf:RDF|feed)(?:\s|>)/i.test(xml)) {
    throw new Error('Djezzy RSS endpoint did not return a recognized RSS or Atom feed');
  }

  const itemMatches = xml.match(/<(?:item|entry)(?:\s[^>]*)?>[\s\S]*?<\/(?:item|entry)\s*>/gi) || [];
  const collected = itemMatches
    .slice(0, MAX_DJEZZY_JOBS)
    .map(normalizeDjezzyItem)
    .filter((row): row is NonNullable<ReturnType<typeof normalizeDjezzyItem>> => Boolean(row));

  let upserted = 0;
  if (collected.length) {
    const { data, error } = await supabase
      .from('external_jobs')
      .upsert(collected, { onConflict: 'source,source_job_id' })
      .select('id');
    if (error) throw error;
    upserted = data?.length || 0;
  }

  return { status: 'success', received: collected.length, upserted };
}


function normalizeSupabaseAshbyJob(job: SupabaseAshbyJob) {
  if (job.isListed === false || !job.title?.trim()) return null;
  const jobUrl = job.jobUrl?.trim() || '';
  const applyUrl = job.applyUrl?.trim() || '';
  if (!/^https:\/\//i.test(jobUrl)) return null;

  const location = job.location?.trim() || '';
  const country = job.address?.postalAddress?.addressCountry || '';
  const workplaceType = job.workplaceType?.toLowerCase() || '';
  const globalRemote = workplaceType === 'remote' && /\bglobal\b/i.test(location);
  const algeriaSpecific = workplaceType === 'remote' && /\balgeria\b/i.test(`${location} ${country}`);
  // Do not misrepresent region-limited, hybrid, or on-site roles as Algeria-eligible.
  if (!globalRemote && !algeriaSpecific) return null;

  const publishedAt = job.publishedAt && Number.isFinite(Date.parse(job.publishedAt))
    ? new Date(job.publishedAt).toISOString()
    : null;
  const employmentType = job.employmentType === 'FullTime'
    ? 'Full-time'
    : job.employmentType === 'PartTime'
      ? 'Part-time'
      : job.employmentType || null;

  return {
    source: 'supabase',
    source_job_id: job.id || jobUrl,
    source_url: /^https:\/\//i.test(applyUrl) ? applyUrl : jobUrl,
    title: job.title.trim().slice(0, 500),
    company_name: 'Supabase',
    location: location.slice(0, 300) || 'Remote, Global',
    employment_type: employmentType?.slice(0, 200) || null,
    seniority_level: null,
    // Keep the listing concise and direct applicants to the employer's original posting.
    description: null,
    salary_min: null,
    salary_max: null,
    salary_currency: null,
    salary_period: null,
    published_at: publishedAt,
    expires_at: null,
    status: 'active',
    last_seen_at: new Date().toISOString(),
    last_checked_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    raw_payload: {
      department: job.department || null,
      team: job.team || null,
      workplace_type: job.workplaceType || null,
      is_remote: job.isRemote === true,
    },
  };
}

async function syncSupabaseJobs(
  supabase: ReturnType<typeof createSupabaseAdminClient>
): Promise<SupabaseJobsSyncResult> {
  try {
    const payload = await fetchJson<SupabaseAshbyResponse>(SUPABASE_ASHBY_API);
    if (!Array.isArray(payload.jobs)) throw new Error('Supabase Ashby feed returned an invalid jobs payload');

    const collected = payload.jobs
      .map(normalizeSupabaseAshbyJob)
      .filter((row): row is NonNullable<ReturnType<typeof normalizeSupabaseAshbyJob>> => Boolean(row));

    let upserted = 0;
    if (collected.length) {
      const { data, error } = await supabase.from('external_jobs')
        .upsert(collected, { onConflict: 'source,source_job_id' }).select('id');
      if (error) throw error;
      upserted = data?.length || 0;
    }

    // The complete public board is authoritative only after a successful response.
    const liveIds = new Set(collected.map(job => job.source_job_id));
    const { data: stored, error: storedError } = await supabase.from('external_jobs')
      .select('source_job_id').eq('source', 'supabase').eq('status', 'active').limit(500);
    if (storedError) throw storedError;

    const staleIds = (stored || []).map(row => row.source_job_id).filter(id => !liveIds.has(id));
    let expired = 0;
    if (staleIds.length) {
      const { data, error } = await supabase.from('external_jobs')
        .update({ status: 'expired', last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('source', 'supabase').in('source_job_id', staleIds).select('source_job_id');
      if (error) throw error;
      expired = data?.length || 0;
    }
    return { status: 'success', received: payload.jobs.length, eligible: collected.length, upserted, expired };
  } catch (error) {
    console.error('[external-jobs-sync] Supabase jobs sync failed:', error);
    return { status: 'error', message: error instanceof Error ? error.message : 'Supabase jobs sync failed', received: 0, eligible: 0, upserted: 0, expired: 0 };
  }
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
    const collected: NonNullable<ReturnType<typeof normalize>>[] = [];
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

    let usaJobsResult: UsaJobsSyncResult;
    try {
      usaJobsResult = await syncUsaJobs(supabase);
    } catch (error) {
      console.error('[external-jobs-sync] USAJOBS sync failed:', error);
      usaJobsResult = {
        status: 'error',
        message: error instanceof Error ? error.message : 'USAJOBS sync failed',
        received: 0,
        upserted: 0,
      };
    }

    const remoteOkResult = await syncRemoteOk(supabase);
    const supabaseJobsResult = await syncSupabaseJobs(supabase);
    let djezzyResult: DjezzySyncResult;
    try {
      djezzyResult = await syncDjezzy(supabase);
    } catch (error) {
      console.error('[external-jobs-sync] Djezzy RSS sync failed:', error);
      djezzyResult = {
        status: 'error',
        message: error instanceof Error ? error.message : 'Djezzy RSS sync failed',
        received: 0,
        upserted: 0,
      };
    }

    return res.status(200).json({
      success: true,
      sources: {
        jobicy: { status: 'success', received: collected.length, upserted, statusChecked, closed },
        usajobs: usaJobsResult,
        remoteok: remoteOkResult,
        supabase: supabaseJobsResult,
        djezzy: djezzyResult,
      },
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[external-jobs-sync] Jobicy sync failed:', error);
    return res.status(502).json({
      error: error instanceof Error ? error.message : 'External jobs sync failed',
    });
  }
}
