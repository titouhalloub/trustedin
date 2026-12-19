import { createHash } from 'crypto';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export type ClientProfile = {
  lang: 'en' | 'fr';
  org: { name: string; contact_email: string | null } | null;
  person: { full_name: string | null; headline: string | null; avatar_url: string | null; identity_verified: boolean; trust_score: number | null };
  reference_count: number;
  credentials: { kind: string; title: string; level: string | null; org: string }[];
  experiences: { title: string; company: string; start: string | null; end: string | null; current: boolean; confirmation: { channel: string; tier: number; by: string | null } | null }[];
  education: { school: string; degree: string | null; field: string | null }[];
  skills: string[];
};

/** Resolves a share token to a public-safe profile. Never returns emails or ids. Null when invalid/revoked/expired. */
export async function loadClientProfile(token: string): Promise<ClientProfile | null> {
  if (!/^[a-f0-9]{48,128}$/.test(token)) return null;
  const admin = createSupabaseAdminClient();
  const { data: share } = await admin.from('profile_shares').select('id, candidate_id, org_id, lang, views, expires_at, revoked_at')
    .eq('token_hash', hashToken(token)).maybeSingle();
  if (!share || share.revoked_at || new Date(share.expires_at) < new Date()) return null;
  const id = share.candidate_id;

  const [prof, exps, edu, skills, vers, creds, org] = await Promise.all([
    admin.from('profiles').select('full_name, headline, avatar_url, verification_level, trust_score').eq('id', id).maybeSingle(),
    admin.from('experiences').select('id, title, company, start_date, end_date, is_current').eq('user_id', id).order('start_date', { ascending: false }).limit(20),
    admin.from('education').select('school, degree, field_of_study').eq('user_id', id).order('start_date', { ascending: false }).limit(10),
    admin.from('skills').select('name').eq('user_id', id).limit(40),
    admin.from('professional_verifications').select('related_entity_id, channel, tier, weight, verifier_name, verifier_email').eq('candidate_id', id).eq('status', 'approved'),
    admin.from('partner_credentials').select('kind, title, level, organizations(name)').eq('candidate_id', id).is('revoked_at', null).order('created_at', { ascending: false }).limit(20),
    share.org_id ? admin.from('organizations').select('name, contact_email').eq('id', share.org_id).maybeSingle() : Promise.resolve({ data: null } as any),
  ]);
  if (!prof.data) return null;

  const ver = vers.data || [];
  const byEntity = new Map<string, any>();
  ver.filter((v: any) => v.related_entity_id).sort((a: any, b: any) => b.weight - a.weight).forEach((v: any) => { if (!byEntity.has(v.related_entity_id)) byEntity.set(v.related_entity_id, v); });
  const refKeys = new Set(ver.map((v: any) => (v.verifier_email || v.verifier_name || '').toLowerCase()).filter(Boolean));

  admin.from('profile_shares').update({ views: (share.views || 0) + 1 }).eq('id', share.id).then(() => {});
  return {
    lang: share.lang === 'fr' ? 'fr' : 'en',
    org: org.data ? { name: org.data.name, contact_email: org.data.contact_email } : null,
    person: { full_name: prof.data.full_name, headline: prof.data.headline, avatar_url: prof.data.avatar_url, identity_verified: prof.data.verification_level === 'verified', trust_score: prof.data.trust_score ?? null },
    reference_count: refKeys.size,
    credentials: (creds.data || []).map((c: any) => ({ kind: c.kind, title: c.title, level: c.level, org: c.organizations?.name || '' })),
    experiences: (exps.data || []).map((e: any) => {
      const v = byEntity.get(e.id);
      return { title: e.title, company: e.company, start: e.start_date, end: e.end_date, current: !!e.is_current, confirmation: v ? { channel: v.channel, tier: v.tier, by: v.verifier_name || null } : null };
    }),
    education: (edu.data || []).map((e: any) => ({ school: e.school, degree: e.degree, field: e.field_of_study })),
    skills: (skills.data || []).map((s: any) => s.name),
  };
}
