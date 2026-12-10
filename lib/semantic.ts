import type { SupabaseClient } from '@supabase/supabase-js';

// gte-small cosine similarities for related texts cluster high, so raw values are mapped from
// [FLOOR, CEIL] to 0..100. Keep in sync with the defaults of the semantic_match signal in the database.
export const SEMANTIC_FLOOR = 0.75;
export const SEMANTIC_CEIL = 0.9;

export const semanticPercent = (similarity: number): number =>
  Math.round(Math.max(0, Math.min(1, (similarity - SEMANTIC_FLOOR) / (SEMANTIC_CEIL - SEMANTIC_FLOOR))) * 100);

// Stores the embedding of a recruiter's description and returns its hash (null if it could not be embedded).
export async function embedQuery(supabase: SupabaseClient, text: string): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('semantic-embed', { body: { text } });
  if (error || !data?.hash) return null;
  return data.hash as string;
}

// Embeds profiles that are new or changed (the function handles 20 per call).
export async function ensureEmbeddings(supabase: SupabaseClient, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  for (let i = 0; i < 3; i++) {
    const { data, error } = await supabase.functions.invoke('semantic-embed', { body: { candidate_ids: ids.slice(0, 50) } });
    if (error || !data || data.embedded_profiles < 20) break;
  }
}
