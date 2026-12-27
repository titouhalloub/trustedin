import type { NextApiRequest, NextApiResponse } from 'next';
import { requireRecruiter } from '@/lib/entitlements';
import { enforceRateLimit } from '@/lib/rateLimit';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { draftModelWithAssistant } from '@/lib/recruiterAssistant';

export const config = { maxDuration: 60 };

// Streams newline-delimited JSON: {type:'step', ...} events while it works, then one {type:'result', ...}.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).end('Method Not Allowed');
  }
  const ctx = await requireRecruiter(req, res);
  if (!ctx) return;
  const supabase = createPagesServerClient({ req, res });

  const { projectId, description } = req.body || {};
  if (!Number.isInteger(projectId) || typeof description !== 'string' || description.trim().length < 30) {
    return res.status(400).json({ error: 'A project and a job description of at least 30 characters are required.' });
  }

  if (!(await enforceRateLimit(ctx.admin, res, { action: 'scoring-assistant', userId: ctx.user.id, max: 20, windowSeconds: 3600 }))) return;
  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  const send = (o: unknown) => res.write(JSON.stringify(o) + '\n');
  try {
    const result = await draftModelWithAssistant(supabase, projectId, description.trim(), (e) => send({ type: 'step', ...e }));
    send({ type: 'result', ...result });
  } catch (e: any) {
    console.error('[assistant] unexpected', e?.message);
    send({ type: 'result', ok: false, message: 'The assistant crashed unexpectedly.', hint: 'Try again; if it repeats, check the Vercel runtime logs.' });
  }
  res.end();
}
