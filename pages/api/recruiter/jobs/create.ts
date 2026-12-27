import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { requireRecruiter } from '@/lib/entitlements';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).end('Method Not Allowed'); }
  const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const title = text(req.body?.title, 200), description = text(req.body?.description, 20000), location = text(req.body?.location, 200);
  if (!title || !description) return res.status(400).json({ error: 'A title and a description are required.' });
  const ctx = await requireRecruiter(req, res);
  if (!ctx) return;

  const { data, error } = await createPagesServerClient({ req, res }).from('jobs')
    .insert({ title, description, location: location || null, recruiter_id: ctx.user.id, status: 'open', application_method: 'platform' })
    .select('id').single();
  if (error) {
    console.error('Error creating job:', error.message);
    return res.status(500).json({ error: 'The job could not be saved.' });
  }
  return res.status(201).json(data);
}
