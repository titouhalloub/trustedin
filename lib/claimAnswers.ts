import type { User } from '@supabase/supabase-js';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

/**
 * Links the answers someone gave by email to their account and pays the credits that were waiting.
 * Safe to call at every sign-in: a second call finds nothing left to do. Server only.
 */
export async function claimAnswers(user: Pick<User, 'id' | 'email' | 'email_confirmed_at'> | null | undefined) {
  if (!user?.email || !user.email_confirmed_at) return { claimed: 0, credits: 0 };
  const { data, error } = await createSupabaseAdminClient().rpc('claim_email_verifications', { p_user: user.id, p_email: user.email });
  if (error) throw error;
  return (data || { claimed: 0, credits: 0 }) as { claimed: number; credits: number };
}
