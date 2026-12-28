import type { NextApiRequest, NextApiResponse } from 'next';
import { canManageJob, requireRecruiter } from '@/lib/entitlements';
import { APPLICATION_STATUSES, DECISION_NEEDED } from '@/lib/jobs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end('Method Not Allowed'); }
  const { applicationId, status } = req.body || {};
  if (!applicationId || !APPLICATION_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid application or status.' });
  const ctx = await requireRecruiter(req, res);
  if (!ctx) return;

  const { data: application } = await ctx.admin.from('job_applications')
    .select('id, job_id, candidate_id, jobs(recruiter_id, organization_id)').eq('id', applicationId).maybeSingle();
  const job = (application as any)?.jobs;
  if (!job || !(await canManageJob(ctx.admin, ctx.user.id, job))) return res.status(404).json({ error: 'Application not found.' });

  const { error } = await ctx.admin.from('job_applications').update({ status }).eq('id', applicationId);
  if (error?.message.includes('DECISION_NEEDED')) return res.status(409).json({ error: DECISION_NEEDED });
  if (error) {
    console.error('Application status update failed:', error.message);
    return res.status(500).json({ error: 'The status could not be saved.' });
  }
  // Kept so that whoever moved an application does not also answer the appeal against it.
  const { job_id, candidate_id } = application as any;
  const { error: moverError } = await ctx.admin.from('stage_movers').upsert({ job_id, person_id: candidate_id, moved_by: ctx.user.id });
  if (moverError) console.error('Could not record who moved the application:', moverError.message);
  return res.status(200).json({ ok: true });
}
