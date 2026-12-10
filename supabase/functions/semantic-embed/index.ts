// Generates gte-small embeddings (built into Supabase Edge Runtime, no external API) for:
//  - an optional recruiter query text  -> stored in scoring_query_embeddings, returns its hash
//  - profiles that are new or changed among candidate_ids (max 20 per call) -> stored in profile_embeddings
// Only recruiters may call it. Writes use the service role; the caller never gets a vector back.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const session = new Supabase.ai.Session('gte-small');

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const embed = async (text: string): Promise<string> => {
  const out = await session.run(text, { mean_pool: true, normalize: true });
  return JSON.stringify(Array.from(out as ArrayLike<number>));
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const auth = req.headers.get('Authorization') ?? '';
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: isRecruiter, error: authErr } = await asUser.rpc('is_recruiter');
  if (authErr || !isRecruiter) return json({ error: 'recruiters only' }, 403);

  let body: { text?: string; candidate_ids?: string[] } = {};
  try { body = await req.json(); } catch { /* empty body is fine */ }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const result: { hash?: string; embedded_profiles: number } = { embedded_profiles: 0 };

  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1000) : '';
  if (text.length >= 3) {
    const { data, error } = await admin.rpc('semantic_store_query', { p_text: text, p_embedding: await embed(text) });
    if (error) return json({ error: error.message }, 500);
    result.hash = data as string;
  }

  const ids = Array.isArray(body.candidate_ids)
    ? body.candidate_ids.filter((x) => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 50)
    : [];
  if (ids.length) {
    const { data: stale, error } = await admin.rpc('semantic_stale_profiles', { p_ids: ids });
    if (error) return json({ error: error.message }, 500);
    for (const row of (stale ?? []) as { user_id: string; content: string; hash: string }[]) {
      const { error: e } = await admin.rpc('semantic_store_profile', {
        p_user: row.user_id, p_hash: row.hash, p_embedding: await embed(row.content),
      });
      if (!e) result.embedded_profiles++;
    }
  }
  return json(result);
});
