import { isHttpUrl } from '@/lib/url';

export const APPLICATION_STATUSES = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected'];

/** Shown when someone sets an offer, a hire or a rejection without a recorded reason. */
export const DECISION_NEEDED = 'Record the decision and its reason on the evaluation page first.';

const EMAIL = /^[^\s@<>"'?&]+@[^\s@<>"'?&]+\.[^\s@<>"'?&]+$/;

export type ApplyAction = { kind: 'link'; href: string } | { kind: 'email'; href: string } | { kind: 'platform' } | { kind: 'none' };

/** How a candidate applies. The contact is typed by whoever posted the job, so only web and email addresses become links. */
export function applyAction(job: { application_method?: string | null; application_contact?: string | null; title: string; is_external?: boolean; source_url?: string | null }): ApplyAction {
  if (job.is_external) return job.source_url && isHttpUrl(job.source_url) ? { kind: 'link', href: job.source_url } : { kind: 'none' };
  const contact = (job.application_contact || '').trim();
  if (job.application_method === 'url') return isHttpUrl(contact) ? { kind: 'link', href: contact } : { kind: 'none' };
  if (job.application_method === 'email') {
    return EMAIL.test(contact) ? { kind: 'email', href: `mailto:${contact}?subject=${encodeURIComponent(`Application: ${job.title}`)}` } : { kind: 'none' };
  }
  return { kind: 'platform' };
}

type JobFacts = {
  is_external?: boolean | null; company_name?: string | null; source_name?: string | null;
  organizations?: { name?: string | null } | null; profiles?: { full_name?: string | null } | null;
  salary_min?: number | null; salary_max?: number | null; salary_currency?: string | null; salary_type?: string | null;
};

/** Who offers the job. */
export function jobPublisher(job: JobFacts): string {
  if (job.is_external) return job.company_name || job.source_name || 'External employer';
  return job.organizations?.name || job.profiles?.full_name || 'A recruiter';
}

type Say = (text: string, values?: Record<string, string | number>) => string;
const english: Say = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
/** "50,000 to 70,000 USD yearly", or null when the job shows no pay. */
export function salaryText(job: JobFacts, t: Say = english): string | null {
  const amounts = [job.salary_min, job.salary_max].filter((n): n is number => !!n).map((n) => n.toLocaleString('en'));
  if (!amounts.length) return null;
  const text = amounts.length === 2 ? (amounts[0] === amounts[1] ? amounts[0] : t('{from} to {to}', { from: amounts[0], to: amounts[1] })) : job.salary_min ? t('From {n}', { n: amounts[0] }) : t('Up to {n}', { n: amounts[0] });
  return [text, job.salary_currency?.toUpperCase(), job.salary_type && t(job.salary_type)].filter(Boolean).join(' ');
}
