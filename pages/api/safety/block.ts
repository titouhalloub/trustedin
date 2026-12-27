import type { NextApiRequest, NextApiResponse } from 'next';
import { isMissingSchema, isUuid } from '@/lib/apiHelpers';
import { requireUser } from '@/lib/orgAccess';

/** GET lists the members you blocked, POST blocks one, DELETE unblocks one. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!['GET', 'POST', 'DELETE'].includes(req.method || '')) { res.setHeader('Allow', 'GET, POST, DELETE'); return res.status(405).json({ error: 'Method not allowed' }); }
  const ctx = await requireUser(req, res);
  if (!ctx) return;
  const { user, admin } = ctx;

  if (req.method === 'GET') {
    const { data, error } = await admin.from('user_blocks').select('blocked_id, created_at').eq('blocker_id', user.id).order('created_at', { ascending: false }).limit(500);
    if (error) return isMissingSchema(error) ? res.status(200).json([]) : res.status(500).json({ error: 'Your blocked members could not be loaded.' });
    const ids = data.map((row) => row.blocked_id);
    const { data: people } = ids.length ? await admin.from('profiles').select('id, full_name, avatar_url').in('id', ids) : { data: [] };
    return res.status(200).json(people || []);
  }

  const target = req.body?.userId;
  if (!isUuid(target) || target === user.id) return res.status(400).json({ error: 'Invalid member.' });
  const { error } = req.method === 'POST'
    ? await admin.from('user_blocks').upsert({ blocker_id: user.id, blocked_id: target }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true })
    : await admin.from('user_blocks').delete().eq('blocker_id', user.id).eq('blocked_id', target);
  if (isMissingSchema(error)) return res.status(503).json({ error: 'Blocking is not available yet.' });
  if (error) {
    console.error('Block change failed:', error.message);
    return res.status(error.code === '23503' ? 404 : 500).json({ error: 'That did not work. Please try again.' });
  }
  return res.status(200).json({ blocked: req.method === 'POST' });
}
