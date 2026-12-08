import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { draftModelWithAssistant } from '@/lib/recruiterAssistant';

export const config = { maxDuration: 60 };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).end('Method Not Allowed');
  }
  const supabase = createPagesServerClient({ req, res });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return res.status(401).json({ error: 'Not authenticated' });

  const { projectId, description } = req.body || {};
  if (!Number.isInteger(projectId) || typeof description !== 'string' || description.trim().length < 30) {
    return res.status(400).json({ error: 'A project and a job description of at least 30 characters are required.' });
  }
  const result = await draftModelWithAssistant(supabase, projectId, description.trim());
  return res.status(result.ok ? 200 : 422).json(result);
}
