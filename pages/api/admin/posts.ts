import type { NextApiRequest, NextApiResponse } from 'next';
import { requireAdmin } from '@/lib/orgAccess';

const PAGE_SIZE = 25;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'DELETE') {
    res.setHeader('Allow', 'GET, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;

  if (req.method === 'DELETE') {
    const id = String(req.query.id || '');
    if (!/^[0-9a-f-]{1,36}$/i.test(id)) return res.status(400).json({ error: 'Invalid post.' });
    const { data, error } = await ctx.admin.from('posts').delete().eq('id', id).select('id');
    if (error) {
      console.error('Admin post delete failed:', error.message);
      return res.status(500).json({ error: 'The post could not be deleted.' });
    }
    if (!data?.length) return res.status(404).json({ error: 'Post not found.' });
    console.info(`Post ${id} deleted by admin ${ctx.user.id}`);
    return res.status(200).json({ ok: true });
  }

  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await ctx.admin
    .from('posts')
    .select('id, content, created_at, author:profiles!posts_author_id_fkey (full_name, username)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (error) {
    console.error('Admin posts query failed:', error.message);
    return res.status(500).json({ error: 'Posts could not be loaded.' });
  }
  return res.status(200).json({ posts: data || [], total: count ?? 0, pageSize: PAGE_SIZE });
}
