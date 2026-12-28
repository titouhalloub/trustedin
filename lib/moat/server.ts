import type { SupabaseClient } from '@supabase/supabase-js';
import { hashToken } from '@/lib/clientProfile';
import { isUuid } from '@/lib/apiHelpers';
import { all, computeStates, rows, skillNames, type SkillName } from '@/lib/platform/server';
import { factShare, isLive, isStrong, STRONG_SOURCES, type Proof } from './rules';

export const PROOF = 'id, person_id, skill_id, level, source, strength, status, observed_at, expires_at, issuer_org_id, organizations(name)';
export const liveProofs = async (admin: SupabaseClient, people: string[]) => (people.length
  ? (await rows<any[]>(admin.from('evidence').select(PROOF).in('person_id', people).eq('status', 'active').order('observed_at', { ascending: false }).limit(1000))).filter((row) => isLive(row)) : []);
export const strongProofs = async (admin: SupabaseClient, people: string[]) => (people.length
  ? (await all<any>(() => admin.from('evidence').select(PROOF).in('person_id', people).eq('status', 'active').gte('strength', 0.6).in('source', STRONG_SOURCES).order('observed_at', { ascending: false }).order('id'), 10_000)).filter((row) => isStrong(row as Proof)) : []);
/** What others may see about one proof. Notes, links and the assessor's name stay private. */
export const publicProof = (row: any) => ({ source: row.source as string, level: Number(row.level), by: (row.organizations?.name as string) ?? null, on: String(row.observed_at).slice(0, 10), until: row.expires_at ? String(row.expires_at).slice(0, 10) : null, strong: isStrong(row) });

/** The last identity check that was passed, while the profile is still verified. No document is stored or shown. */
export async function identityOf(admin: SupabaseClient, person: string): Promise<{ on: string; provider: string } | null> {
  const [profile, check] = await Promise.all([
    rows<any>(admin.from('profiles').select('verification_level').eq('id', person).maybeSingle()),
    rows<any>(admin.from('identity_checks').select('checked_at, provider').eq('person_id', person).eq('result', 'verified').order('checked_at', { ascending: false }).limit(1).maybeSingle()),
  ]);
  return profile?.verification_level === 'verified' && check ? { on: String(check.checked_at).slice(0, 10), provider: check.provider } : null;
}
/** The newest answer to a consent question. */
export async function consentNow(admin: SupabaseClient, person: string, purpose: string, orgId: number | null = null): Promise<boolean> {
  return rows<boolean>(admin.rpc('has_consent', { p_person: person, p_purpose: purpose, p_org: orgId }));
}

export type SharedProof = {
  name: string | null; identity: { on: string; provider: string } | null; made_on: string; until: string; names: Record<string, SkillName>;
  skills: { skill_id: string; level: number; confidence: number; conflict: boolean; proofs: ReturnType<typeof publicProof>[] }[];
};
/** What a visitor with the link sees. Everything is read again now, so a withdrawn proof is gone at once. Null when the link no longer works. */
export async function loadSharedProof(admin: SupabaseClient, token: string): Promise<SharedProof | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const share = await rows<any>(admin.from('proof_shares').select('*').eq('token_hash', hashToken(token)).maybeSingle());
  if (!share || share.revoked_at || Date.parse(share.expires_at) <= Date.now()) return null;
  const [states, proofs, names, identity, profile] = await Promise.all([
    computeStates(admin, [share.person_id], false), liveProofs(admin, [share.person_id]), skillNames(admin, share.skill_ids),
    share.show_identity ? identityOf(admin, share.person_id) : null, share.show_name ? rows<any>(admin.from('profiles').select('full_name').eq('id', share.person_id).maybeSingle()) : null,
  ]);
  const mine = states.get(share.person_id)!;
  const { error } = await admin.rpc('count_proof_view', { p_id: share.id });
  if (error) console.error('Proof link view not counted:', error.message);
  return {
    name: profile?.full_name ?? null, identity, made_on: String(share.created_at).slice(0, 10), until: String(share.expires_at).slice(0, 10), names,
    // All proof of a chosen skill counts and is listed, also when it disagrees. Choosing only the best ones would mislead.
    skills: (share.skill_ids as string[]).filter((skill) => mine.has(skill)).map((skill) => {
      const { level, confidence, conflict } = mine.get(skill)!;
      return { skill_id: skill, level, confidence, conflict, proofs: proofs.filter((row) => row.skill_id === skill).map(publicProof) };
    }),
  };
}

export type EmployerFacts = {
  id: number; name: string; jobs: number; pay_shown: number | null; reply_days: number | null; answered: number | null; confirmed_hires: number; kept_90: number | null;
  job_as_described: number | null; upheld_complaints: number; solved_complaints: number; proofs_accepted: number | null;
};
/** Facts counted from what happened on Trustedin. Only for organizations Trustedin knows, and shares only from five cases. */
export async function loadEmployerFacts(admin: SupabaseClient, orgId: number): Promise<EmployerFacts | null> {
  if (!Number.isSafeInteger(orgId) || orgId <= 0) return null;
  const org = await rows<any>(admin.from('organizations').select('id, name, customer_status, partner_status').eq('id', orgId).maybeSingle());
  if (!org || (org.customer_status !== 'active' && org.partner_status !== 'approved')) return null;
  const f = await rows<any>(admin.rpc('employer_facts', { p_org: orgId })); const n = (key: string) => Number(f[key] || 0);
  return {
    id: Number(org.id), name: org.name, jobs: n('jobs'), pay_shown: factShare(n('jobs_with_pay'), n('jobs')), reply_days: f.reply_days === null || f.reply_days === undefined ? null : Number(f.reply_days),
    answered: factShare(n('answered'), n('applications')), confirmed_hires: n('confirmed_hires'), kept_90: factShare(n('kept_90'), n('asked_90')),
    job_as_described: f.job_as_described === null || f.job_as_described === undefined ? null : Number(f.job_as_described), upheld_complaints: n('upheld_complaints'), solved_complaints: n('solved_complaints'),
    proofs_accepted: factShare(n('proofs_accepted'), n('proof_choices')),
  };
}
export const uuids = (value: unknown, max: number): string[] => (Array.isArray(value) ? [...new Set(value.filter(isUuid))].slice(0, max) : []);
