import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

const GH_HEADERS = (token: string) => ({
  Authorization: `token ${token}`,
  Accept: 'application/vnd.github+json',
});

async function ghJson(url: string, token: string): Promise<any | null> {
  try {
    const r = await fetch(url, { headers: GH_HEADERS(token) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).end('Method Not Allowed');
  }

  try {
    const supabase = createPagesServerClient({ req, res });

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { data: githubProfile, error: pErr } = await supabase
      .from('github_profiles')
      .select('token')
      .eq('id', user.id)
      .single();

    if (pErr || !githubProfile?.token) {
      return res.status(400).json({ error: 'GitHub token not found. Please reconnect.' });
    }

    const token = githubProfile.token;

    const gh = await ghJson('https://api.github.com/user', token);
    if (!gh) {
      return res.status(502).json({ error: 'Failed to query GitHub' });
    }
    const { login: username, followers, public_repos } = gh;

    // Contribution quality (best effort: a failed lookup counts as zero, never as an error).
    const since = new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const [mergedPrs, recentCommits, repos] = await Promise.all([
      // Merged pull requests the user opened in repositories owned by someone else.
      ghJson(`https://api.github.com/search/issues?q=${encodeURIComponent(`author:${username} type:pr is:merged -user:${username}`)}&per_page=1`, token),
      ghJson(`https://api.github.com/search/commits?q=${encodeURIComponent(`author:${username} committer-date:>${since}`)}&per_page=1`, token),
      ghJson('https://api.github.com/user/repos?affiliation=owner&per_page=100', token),
    ]);
    const originals = Array.isArray(repos) ? repos.filter((r: any) => !r.fork && !r.archived) : [];

    // Written with the service role: users cannot edit their own quality stats.
    const admin = createSupabaseAdminClient();
    const { error: upsertError } = await admin.from('github_profiles').upsert({
      id: user.id,
      username,
      followers: followers || 0,
      public_repos: public_repos || 0,
      merged_prs: mergedPrs?.total_count || 0,
      recent_contributions: recentCommits?.total_count || 0,
      total_stars: originals.reduce((n: number, r: any) => n + (r.stargazers_count || 0), 0),
      original_repos: originals.length,
      synced_at: new Date().toISOString(),
    });
    if (upsertError) throw upsertError;
    // A database trigger recomputes the Trust Score after this write.

    return res.status(200).json({ message: `GitHub data for ${username} synced successfully.` });
  } catch (error: any) {
    console.error('API Error in /api/sync-github:', error);
    return res.status(500).json({ error: error.message || 'An internal server error occurred.' });
  }
}
