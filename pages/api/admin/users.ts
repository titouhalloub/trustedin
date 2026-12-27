import type { NextApiRequest, NextApiResponse } from 'next';
import { fetchAllRows } from '@/lib/adminLists';
import { requireAdmin } from '@/lib/orgAccess';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;
  try {
    return res.status(200).json(await fetchAllRows((from, to) => ctx.admin.from('profiles')
      .select('id, full_name, username, role, created_at').order('created_at', { ascending: false }).order('id').range(from, to)));
  } catch (error: any) {
    console.error('API /admin/users error:', error?.message);
    return res.status(500).json({ error: 'The members could not be loaded.' });
  }
}
