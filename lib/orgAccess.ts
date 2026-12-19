import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

export type OrgRole = 'owner' | 'recruiter' | 'viewer';

/** Returns the signed-in user and, when orgId is given, their active role in it. Sends 401/403 itself and returns null on failure. */
export async function requireOrgUser(req: NextApiRequest, res: NextApiResponse, orgId?: number, allowed: OrgRole[] = ['owner', 'recruiter']) {
  const supabase = createPagesServerClient({ req, res });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) { res.status(401).json({ error: 'Not authenticated' }); return null; }
  const admin = createSupabaseAdminClient();
  if (orgId === undefined) return { user, admin, role: null as OrgRole | null };
  const { data: role } = await admin.rpc('org_role', { p_org: orgId, p_user: user.id });
  if (!role || !allowed.includes(role as OrgRole)) { res.status(403).json({ error: 'You do not have access to this organization.' }); return null; }
  return { user, admin, role: role as OrgRole };
}
