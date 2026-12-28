import type { NextApiRequest, NextApiResponse } from 'next';
import { applyAction } from '@/lib/jobs';
import { requireUser } from '@/lib/orgAccess';
import { employerOf } from '@/lib/platform/server';
import { enforceRateLimit } from '@/lib/rateLimit';

/** Applies to a job posted on TrustedIn with the member's profile, or withdraws an application nobody has acted on yet. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    res.setHeader('Allow', 'POST, DELETE');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  const jobId = Number(req.body?.jobId);
  if (!Number.isInteger(jobId) || jobId <= 0) return res.status(400).json({ error: 'Invalid job.' });
  const ctx = await requireUser(req, res);
  if (!ctx) return;
  const { user, admin } = ctx;

  const { data: existing, error: existingError } = await admin.from('job_applications')
    .select('id, status').eq('job_id', jobId).eq('candidate_id', user.id).limit(1).maybeSingle();
  if (existingError) {
    console.error('Application lookup failed:', existingError.message);
    return res.status(500).json({ error: 'Your application could not be checked. Please try again.' });
  }

  if (req.method === 'DELETE') {
    if (!existing) return res.status(200).json({ applied: false });
    if (existing.status !== 'applied') return res.status(409).json({ error: 'The recruiter is already working on this application.' });
    const { error } = await admin.from('job_applications').delete().eq('id', existing.id).eq('status', 'applied');
    if (error) return res.status(500).json({ error: 'Your application could not be withdrawn.' });
    return res.status(200).json({ applied: false });
  }

  if (existing) return res.status(200).json({ applied: true });
  if (!(await enforceRateLimit(admin, res, { action: 'job-apply', userId: user.id, max: 50, windowSeconds: 86400 }))) return;

  const { data: job } = await admin.from('jobs')
    .select('*').eq('id', jobId).maybeSingle();
  if (!job || job.status !== 'open') return res.status(404).json({ error: 'This job is no longer open.' });
  if (job.internal_only && !(await employerOf(admin, user.id)).includes(Number(job.organization_id))) return res.status(404).json({ error: 'This job is no longer open.' });
  if (job.recruiter_id === user.id) return res.status(400).json({ error: 'You posted this job.' });
  if (applyAction(job).kind !== 'platform') return res.status(400).json({ error: 'This employer takes applications elsewhere.' });
  // The deadline is a date: applications stay open until the end of that day.
  if (job.application_deadline && Date.parse(job.application_deadline) + 86400000 < Date.now()) {
    return res.status(400).json({ error: 'The deadline for this job has passed.' });
  }

  const { error } = await admin.from('job_applications').insert({ job_id: job.id, candidate_id: user.id, status: 'applied' });
  if (error && error.code !== '23505') {
    console.error('Application insert failed:', error.message);
    return res.status(500).json({ error: 'Your application could not be sent. Please try again.' });
  }
  return res.status(201).json({ applied: true });
}
