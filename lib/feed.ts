import type { SupabaseClient } from '@supabase/supabase-js';
import { transformRawPost } from '@/lib/utils';
import type { Post } from '@/lib/types';

export const FEED_PAGE = 20;
// These ids travel in the request address, which has a length limit. The newest ones are used.
const MAX_IDS = 200;

const POST_COLUMNS = `
  id, content, author_id, created_at, media_urls,
  author:profiles!author_id(full_name, username, avatar_url, verification_level),
  likes:post_likes(count), comments:post_comments(count), shares:post_shares(count),
  user_likes:post_likes(user_id),
  post_comments(id, content, created_at, profiles!post_comments_user_id_fkey(username, avatar_url))`;

/** Members this person is connected with. */
export async function fetchConnectionIds(supabase: SupabaseClient, userId: string): Promise<string[]> {
  const { data } = await supabase.from('connections').select('requester_id, addressee_id')
    .eq('status', 'accepted').or(`requester_id.eq.${userId},addressee_id.eq.${userId}`).order('created_at', { ascending: false }).limit(MAX_IDS);
  return (data || []).map((row) => (row.requester_id === userId ? row.addressee_id : row.requester_id));
}

/** Which posts this person may see: their own, public ones, and "connections" posts of people they know. */
export function audienceFilter(userId: string, connectionIds: string[]): string {
  const parts = [`author_id.eq.${userId}`, 'audience.is.null', 'audience.eq.anyone'];
  if (connectionIds.length) parts.push(`and(audience.eq.connections,author_id.in.(${connectionIds.join(',')}))`);
  return parts.join(',');
}

/** One page of posts, newest first. `before` is the date of the last post shown; `authorId` limits it to one member. */
export async function fetchPosts(supabase: SupabaseClient, userId: string, { before, authorId }: { before?: string; authorId?: string } = {}) {
  let query = supabase.from('posts').select(POST_COLUMNS)
    // Only this member's own like is needed, not everyone who liked the post.
    .eq('user_likes.user_id', userId)
    .order('created_at', { ascending: false }).limit(FEED_PAGE);
  if (authorId !== userId) query = query.or(audienceFilter(userId, await fetchConnectionIds(supabase, userId)));
  if (authorId) query = query.eq('author_id', authorId);
  if (before) query = query.lt('created_at', before);
  const { data, error } = await query;
  if (error) console.error('Error fetching posts:', error.message);
  return {
    posts: (data || []).map((p) => transformRawPost(p, userId)) as Post[],
    hasMore: data?.length === FEED_PAGE,
    failed: !!error,
  };
}

/** Suggested people: members this person does not follow yet. */
export async function fetchSuggestions(supabase: SupabaseClient, userId: string) {
  const { data: follows } = await supabase.from('follows').select('following_id').eq('follower_id', userId).limit(MAX_IDS);
  const excluded = [userId, ...(follows || []).map((f) => f.following_id)];
  const { data } = await supabase.from('profiles')
    .select('id, full_name, username, headline, trust_score, verification_level, avatar_url')
    .not('id', 'in', `(${excluded.join(',')})`).limit(5);
  return data || [];
}

/** A PostgREST `or` filter for "any of these columns contains the text". Commas, quotes and wildcards in the text are safe. */
export function containsAny(columns: string[], text: string): string {
  const pattern = `%${text.trim().slice(0, 100).replace(/[\\%_]/g, '\\$&')}%`;
  const quoted = `"${pattern.replace(/[\\"]/g, '\\$&')}"`;
  return columns.map((column) => `${column}.ilike.${quoted}`).join(',');
}
