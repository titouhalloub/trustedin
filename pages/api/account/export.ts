import type { NextApiRequest, NextApiResponse } from 'next';
import { fetchAllRows } from '@/lib/adminLists';
import { requireUser } from '@/lib/orgAccess';
import { enforceRateLimit } from '@/lib/rateLimit';

export const config = { api: { responseLimit: false } };

// Table, the column holding the member's id, and the columns to include.
// github_profiles is listed by column because it also stores the GitHub access token.
const SOURCES: [table: string, owner: string, columns?: string][] = [
  ['profiles', 'id'], ['experiences', 'user_id'], ['education', 'user_id'], ['skills', 'user_id'], ['profile_links', 'user_id'],
  ['github_profiles', 'id', 'username, followers, public_repos, synced_at'],
  ['posts', 'author_id'], ['post_comments', 'user_id'], ['post_likes', 'user_id'], ['papo', 'user_id'],
  ['messages', 'sender_id'], ['job_applications', 'candidate_id'], ['notifications', 'user_id'],
  ['verification_submissions', 'user_id'], ['professional_verifications', 'candidate_id'],
  ['trust_score_breakdowns', 'user_id'], ['score_history', 'user_id'], ['user_blocks', 'blocker_id'],
];

/** Downloads the member's own data as one JSON file. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const ctx = await requireUser(req, res);
  if (!ctx) return;
  const { user, admin } = ctx;
  if (!(await enforceRateLimit(admin, res, { action: 'account-export', userId: user.id, max: 5, windowSeconds: 86400 }))) return;

  const data: Record<string, unknown[]> = {};
  const missing: string[] = [];
  const collect = async (name: string, run: Parameters<typeof fetchAllRows>[0]) => {
    try { data[name] = await fetchAllRows(run); } catch (error: any) { missing.push(name); console.error(`Export of ${name} failed:`, error?.message); }
  };
  await Promise.all([
    ...SOURCES.map(([table, owner, columns]) => collect(table, (a, b) => admin.from(table).select(columns || '*').eq(owner, user.id).range(a, b))),
    collect('connections', (a, b) => admin.from('connections').select('*').or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`).range(a, b)),
    collect('follows', (a, b) => admin.from('follows').select('*').or(`follower_id.eq.${user.id},following_id.eq.${user.id}`).range(a, b)),
    collect('endorsements', (a, b) => admin.from('endorsements').select('*').or(`endorser_id.eq.${user.id},endorsee_id.eq.${user.id}`).range(a, b)),
  ]);

  // What the person who confirmed earned is their business, not the member's.
  data.professional_verifications = data.professional_verifications?.map((row: any) => { const { credit_amount, credit_paid_at, ...rest } = row; return rest; });

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="trustedin-my-data.json"');
  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(200).send(JSON.stringify({
    exported_at: new Date().toISOString(),
    account: { id: user.id, email: user.email, created_at: user.created_at },
    // Named so that an incomplete file never looks complete.
    could_not_be_included: missing,
    data,
  }, null, 2));
}
