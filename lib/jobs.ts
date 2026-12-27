import { isHttpUrl } from '@/lib/url';

export const APPLICATION_STATUSES = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected'];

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
