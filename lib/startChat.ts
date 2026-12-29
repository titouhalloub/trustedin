import type { SupabaseClient } from '@supabase/supabase-js';

export type ChatStart = { status: number; error?: string; conversation_id?: number | string; charged?: boolean; new_balance?: number };

/** The chat two members already have, if any. */
async function existingChat(admin: SupabaseClient, me: string, other: string): Promise<number | string | null> {
  const ids = async (user: string) => {
    const found: (number | string)[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin.from('conversation_participants').select('id, conversation_id').eq('user_id', user).order('id').range(from, from + 999);
      if (error) throw error;
      found.push(...(data || []).map((row: any) => row.conversation_id));
      if ((data || []).length < 1000) return found;
    }
  };
  const [mine, theirs] = await Promise.all([ids(me), ids(other)]); const known = new Set(theirs);
  return mine.find((id) => known.has(id)) ?? null;
}

/**
 * Opens a chat with another member. Only a new chat costs a credit, and the credit comes back if the chat could not be opened.
 * `member` is the client of the signed-in person, `admin` the server's own. `me` comes from the session, never from the request.
 */
export async function startChat(admin: SupabaseClient, member: SupabaseClient, me: string, other: string): Promise<ChatStart> {
  if (me === other) return { status: 400, error: 'You cannot start a chat with yourself.' };
  const { data: blocked, error: blockError } = await admin.rpc('is_blocked_between', { p_a: me, p_b: other });
  if (blockError) throw blockError;
  if (blocked) return { status: 409, error: 'You cannot contact this member.' };

  const existing = await existingChat(admin, me, other);
  if (existing !== null) return { status: 200, conversation_id: existing, charged: false };

  // One locked step checks the balance and takes the credit, so parallel requests cannot overspend.
  const { data: balance, error: spendError } = await admin.rpc('spend_credits', { p_user: me, p_amount: 1 });
  if (spendError?.message?.includes('INSUFFICIENT_CREDITS')) return { status: 403, error: 'Insufficient credits.' };
  if (spendError?.message?.includes('PROFILE_NOT_FOUND')) return { status: 404, error: 'Profile not found.' };
  if (spendError) throw spendError;

  const { data, error } = await member.rpc('get_or_create_conversation', { other_user_id: other }).maybeSingle();
  const id = (data as { id: number | string } | null)?.id;
  if (!error && id) return { status: 200, conversation_id: id, charged: true, new_balance: balance };

  console.error('Chat could not be opened, returning the credit:', error?.message);
  // 'verification_reward' is the only "earn" reason the credit ledger accepts today.
  const { error: refundError } = await admin.rpc('handle_credit_transaction', { p_user_id: me, p_amount: 1, p_reason: 'verification_reward' });
  if (refundError) console.error(`The credit of ${me} was not returned:`, refundError.message);
  return { status: 500, error: refundError ? 'The chat could not be opened. Please contact us about your credit.' : 'The chat could not be opened. No credit was used.' };
}
