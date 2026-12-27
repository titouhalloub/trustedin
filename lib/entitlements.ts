import type { NextApiRequest, NextApiResponse } from 'next';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireOrgUser } from '@/lib/orgAccess';

/** True when a subscription row gives access now. A trial stops at its end date; a paid plan stops when its status changes. */
export function subscriptionGivesAccess(row: Record<string, any> | null | undefined, now = Date.now()): boolean {
  if (row?.status === 'active') return true;
  if (row?.status !== 'trialing') return false;
  const end = row.current_period_ends_at ?? row.current_period_end ?? row.trial_ends_at ?? row.trial_end;
  const endsAt = typeof end === 'number' ? end * (end < 1e12 ? 1000 : 1) : Date.parse(end);
  return Number.isFinite(endsAt) && endsAt > now; // a trial without a readable end date would never end
}

/** Recruiter tools are open to admins, subscribers, and recruiters of an active enterprise customer. */
export async function hasRecruiterAccess(admin: SupabaseClient, userId: string): Promise<boolean> {
  const [profile, subscriptions, memberships] = await Promise.all([
    admin.from('profiles').select('role').eq('id', userId).maybeSingle(),
    // "*" on purpose: the end date column has two names in this codebase.
    admin.from('subscriptions').select('*').eq('user_id', userId).in('status', ['active', 'trialing']).limit(10),
    admin.from('user_organizations').select('role, organizations(customer_status)')
      .eq('user_id', userId).eq('status', 'approved').in('role', ['owner', 'recruiter']),
  ]);
  if (profile.data?.role === 'admin') return true;
  if (subscriptions.data?.some((row) => subscriptionGivesAccess(row))) return true;
  return !!memberships.data?.some((row: any) => row.organizations?.customer_status === 'active');
}

export async function requireRecruiter(req: NextApiRequest, res: NextApiResponse) {
  const ctx = await requireOrgUser(req, res);
  if (!ctx) return null;
  if (!(await hasRecruiterAccess(ctx.admin, ctx.user.id))) {
    res.status(402).json({ error: 'This needs a recruiter plan.' });
    return null;
  }
  return ctx;
}

/** True for the person who posted the job and for owners and recruiters of the organization it was posted under. */
export async function canManageJob(admin: SupabaseClient, userId: string, job: { recruiter_id: string | null; organization_id?: number | null }) {
  if (job.recruiter_id === userId) return true;
  if (!job.organization_id) return false;
  const { data: role } = await admin.rpc('org_role', { p_org: job.organization_id, p_user: userId });
  return role === 'owner' || role === 'recruiter';
}
