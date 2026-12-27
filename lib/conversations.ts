import type { SupabaseClient } from '@supabase/supabase-js';

/** The member's conversations. Those with people they blocked are hidden, not deleted. */
export async function fetchConversations<T extends { other_participant?: { id: string } | null }>(supabase: SupabaseClient, userId: string) {
  const [{ data, error }, { data: blocks }] = await Promise.all([
    supabase.rpc('get_my_conversations_list'),
    supabase.from('user_blocks').select('blocked_id').eq('blocker_id', userId),
  ]);
  const blocked = new Set((blocks || []).map((row) => row.blocked_id));
  return { conversations: ((data as T[]) || []).filter((c) => !blocked.has(c.other_participant?.id)), error };
}
