import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextApiRequest, NextApiResponse } from 'next';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { isMissingSchema, isUuid } from '@/lib/apiHelpers';
import { canManageJob, hasRecruiterAccess } from '@/lib/entitlements';
import { requireUser, type OrgRole } from '@/lib/orgAccess';
import { enforceRateLimit } from '@/lib/rateLimit';
import { isLanguage } from './languages';
import { STRENGTH, UNSUPERVISED_TEST, candidateFit, checkRules, diversify, jobFit, nextSkills, relatedExperience, skillState, type EvidenceRow, type Fit, type Preferences, type Requirement, type RuleAnswer, type Similar, type SkillState, type Source, type States } from './engine';

// ------------------------------------------------------------ request handling
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const fail = (status: number, message: string): never => { throw new HttpError(status, message); };
export type Ctx = { req: NextApiRequest; res: NextApiResponse; admin: SupabaseClient; user: User; body: any; query: Record<string, string> };
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** The language the member is reading in, for skill names. */
const reading = new AsyncLocalStorage<string>();
/** The same for pages drawn on the server. */
export const inLanguage = <V>(lang: string, work: () => Promise<V>) => reading.run(lang, work);
/** Signed-in JSON route: checks the method and the session, limits writes, and turns known errors into short answers. */
export const route = (handlers: Partial<Record<Method, (ctx: Ctx) => Promise<unknown>>>) => async (req: NextApiRequest, res: NextApiResponse) => {
  const handler = handlers[req.method as Method];
  if (!handler) { res.setHeader('Allow', Object.keys(handlers).join(', ')); return res.status(405).json({ error: 'Method Not Allowed' }); }
  const signedIn = await requireUser(req, res);
  if (!signedIn) return;
  const { admin, user } = signedIn;
  if (req.method !== 'GET' && !(await enforceRateLimit(admin, res, { action: 'platform-write', userId: user.id, max: 300, windowSeconds: 3600 }))) return;
  const query = Object.fromEntries(Object.entries(req.query).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value || '']));
  try {
    const lang = req.headers['x-language'];
    const answer = await reading.run(isLanguage(lang) ? lang : 'en', () => handler({ req, res, admin, user, query, body: req.body && typeof req.body === 'object' ? req.body : {} }));
    if (!res.headersSent) { res.setHeader('Cache-Control', 'private, no-store'); res.status(200).json(answer ?? { ok: true }); }
  } catch (error: any) {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (isMissingSchema(error)) return res.status(503).json({ error: 'This part is not switched on yet. The database update is missing.' });
    console.error(`${req.method} ${req.url?.split('?')[0]} failed:`, error?.message || error);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

/** The rows of a database answer, or its error thrown. */
export async function rows<T = any>(query: PromiseLike<{ data: any; error: any }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw error;
  return data as T;
}
/** Reads every page, because the database answers with at most 1,000 rows at a time. */
export async function all<T = any>(build: () => any, max = 50_000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const page = await rows<T[]>(build().range(from, from + 999));
    out.push(...page);
    if (page.length < 1000) break;
  }
  return out;
}
/** Long id lists do not fit in one address, so they are read in groups. */
async function byIds<T = any>(ids: string[], read: (group: string[]) => any): Promise<T[]> {
  const unique = [...new Set(ids)]; const groups: string[][] = [];
  for (let i = 0; i < unique.length; i += 100) groups.push(unique.slice(i, i + 100));
  return (await Promise.all(groups.map((group) => all<T>(() => read(group))))).flat();
}

export const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
export const list = (value: unknown, max = 20, length = 60) => (Array.isArray(value) ? [...new Set(value.map((item) => text(item, length)).filter(Boolean))].slice(0, max) : []);
export const number = (value: unknown, low: number, high: number): number | null => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : typeof value === 'number' ? value : NaN;
  return Number.isFinite(n) && n >= low && n <= high ? n : null;
};
export const id = (value: unknown, message = 'Not found.'): string => (isUuid(value) ? value : fail(404, message));
export const day = (value: unknown): string | null => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null);

/** The member's role in the organization, or a 403. */
export async function orgRole(ctx: Ctx, organization: unknown, allowed: OrgRole[] = ['owner', 'recruiter']): Promise<{ orgId: number; role: OrgRole }> {
  const orgId = Number(organization);
  if (!Number.isInteger(orgId) || orgId <= 0) fail(400, 'Missing organization.');
  const role = await rows<OrgRole | null>(ctx.admin.rpc('org_role', { p_org: orgId, p_user: ctx.user.id }));
  if (!role || !allowed.includes(role)) return fail(403, 'You do not have access to this organization.');
  return { orgId, role };
}
export async function isAdmin(ctx: Ctx) {
  const superAdmin = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (superAdmin && ctx.user.email_confirmed_at && ctx.user.email?.toLowerCase() === superAdmin) return true;
  return (await rows(ctx.admin.from('profiles').select('role').eq('id', ctx.user.id).maybeSingle()))?.role === 'admin';
}
export type Job = { id: number; title: string; status: string; recruiter_id: string | null; organization_id: number | null; internal_only: boolean; fixed_rules: any; location: string | null; employment_type: string | null; seniority_level: string | null; salary_min: number | null; salary_max: number | null; salary_currency: string | null; salary_type: string | null };
const JOB = 'id, title, status, recruiter_id, organization_id, internal_only, fixed_rules, location, employment_type, seniority_level, salary_min, salary_max, salary_currency, salary_type';
export async function readJob(ctx: Ctx, jobId: unknown): Promise<Job> {
  const n = Number(jobId);
  const job = Number.isInteger(n) && n > 0 ? await rows<Job | null>(ctx.admin.from('jobs').select(JOB).eq('id', n).maybeSingle()) : null;
  return job ?? fail(404, 'Job not found.');
}
export async function managedJob(ctx: Ctx, jobId: unknown): Promise<Job> {
  const job = await readJob(ctx, jobId);
  if (!(await canManageJob(ctx.admin, ctx.user.id, job))) fail(404, 'Job not found.');
  // Any member can create a job row, so owning one is not enough to see other people's skills.
  return (await hasRecruiterAccess(ctx.admin, ctx.user.id)) ? job : fail(402, 'This needs a recruiter plan.');
}
/** Employers inside the company, or one of the internal jobs' own employees. */
export async function employerOf(admin: SupabaseClient, person: string): Promise<number[]> {
  const [links, roles] = await Promise.all([
    rows(admin.from('org_member_links').select('organization_id').eq('user_id', person).eq('status', 'accepted').eq('relation', 'employee')),
    rows(admin.from('user_organizations').select('organization_id').eq('user_id', person).eq('status', 'approved')),
  ]);
  return [...new Set([...links, ...roles].map((row: any) => Number(row.organization_id)))];
}
export async function notify(admin: SupabaseClient, person: string, type: string, actor: string | null) {
  const { error } = await admin.from('notifications').insert({ user_id: person, actor_id: actor, type });
  if (error) console.error('Notification not saved:', error.message);
}

// ------------------------------------------------------------ skills
export type SkillName = { id: string; kind: string; half_life: number; status: string; en: string; [lang: string]: string | number };
/** Skill names in English and in the member's language. */
export async function skillNames(admin: SupabaseClient, ids: string[]): Promise<Record<string, SkillName>> {
  const lang = reading.getStore() || 'en';
  const [nodes, labels] = await Promise.all([
    byIds(ids, (group) => admin.from('skill_nodes').select('id, slug, kind, half_life_months, status').in('id', group).order('id')),
    byIds(ids, (group) => admin.from('skill_labels').select('skill_id, lang, label').in('skill_id', group).eq('preferred', true).order('id')),
  ]);
  const byLang = new Map<string, string>(labels.map((row: any) => [`${row.skill_id}:${row.lang}`, row.label]));
  return Object.fromEntries(nodes.map((node: any) => {
    // A skill first added in another language has no English name yet, so any name it has is used.
    const english = byLang.get(`${node.id}:en`) || labels.find((row: any) => row.skill_id === node.id)?.label || node.slug;
    return [node.id, { id: node.id, kind: node.kind, half_life: node.half_life_months, status: node.status, en: english, [lang]: byLang.get(`${node.id}:${lang}`) || english }];
  }));
}
/** Turns ids or names typed by a person into known skills. Unknown names become proposals for the admin to review. */
export async function skillId(admin: SupabaseClient, value: unknown): Promise<string | null> {
  if (isUuid(value)) return (await rows(admin.from('skill_nodes').select('id').eq('id', value).in('status', ['active', 'proposed']).maybeSingle()))?.id ?? null;
  const name = text(value, 100);
  return name.length >= 2 ? rows<string | null>(admin.rpc('propose_skill_in', { p_name: name, p_lang: reading.getStore() === 'en' ? null : reading.getStore() ?? null })) : null;
}
export async function similarSkills(admin: SupabaseClient, ids: string[]): Promise<Similar> {
  const [out, back] = await Promise.all(['from_id', 'to_id'].map((side) =>
    byIds(ids, (group) => admin.from('skill_edges').select('from_id, to_id, weight').eq('kind', 'similar').eq('status', 'approved').in(side, group).order('from_id').order('to_id'))));
  const map: Similar = new Map();
  const add = (skill: string, other: string, weight: number) => map.set(skill, [...(map.get(skill) || []), { skill_id: other, weight }]);
  for (const edge of out) add(edge.from_id, edge.to_id, Number(edge.weight));
  for (const edge of back) add(edge.to_id, edge.from_id, Number(edge.weight));
  return map;
}
const EVIDENCE = 'id, person_id, skill_id, level, source, strength, observed_at, expires_at, status';
export type PersonSkills = Map<string, SkillState>;
/** Every level is calculated again from the proof, then saved, so a saved score can never drift away from it. */
export async function computeStates(admin: SupabaseClient, people: string[], save = true): Promise<Map<string, PersonSkills>> {
  const evidence = await byIds(people, (group) => admin.from('evidence').select(EVIDENCE).in('person_id', group).eq('status', 'active').order('id'));
  const skills = [...new Set(evidence.map((row: any) => row.skill_id as string))];
  const halfLife = new Map<string, number>((await byIds(skills, (group) => admin.from('skill_nodes').select('id, half_life_months').in('id', group).order('id'))).map((row: any) => [row.id, row.half_life_months]));
  const grouped = new Map<string, Map<string, EvidenceRow[]>>(people.map((person) => [person, new Map()]));
  for (const row of evidence) { const mine = grouped.get(row.person_id)!; mine.set(row.skill_id, [...(mine.get(row.skill_id) || []), row]); }
  const out = new Map<string, PersonSkills>();
  for (const [person, bySkill] of grouped) {
    const states: PersonSkills = new Map();
    for (const [skill, proof] of bySkill) { const state = skillState(proof, halfLife.get(skill) ?? 36); if (state) states.set(skill, state); }
    out.set(person, states);
  }
  if (save && people.length) {
    const model = await modelId(admin, 'skill_state'); const now = new Date().toISOString();
    const saved = [...out].flatMap(([person_id, states]) => [...states].map(([skill_id, s]) => ({ person_id, skill_id, level: s.level, confidence: s.confidence, conflict: s.conflict, model_id: model, computed_at: now })));
    for (let i = 0; i < saved.length; i += 500) await rows(admin.from('skill_states').upsert(saved.slice(i, i + 500)));
    // Skills whose proof was withdrawn or has expired must not keep an old level.
    for (const [person, states] of out) {
      let old = admin.from('skill_states').delete().eq('person_id', person);
      if (states.size) old = old.lt('computed_at', now);
      await rows(old);
    }
  }
  return out;
}
const models = new Map<string, { id: string; until: number }>();
export async function modelId(admin: SupabaseClient, kind: string): Promise<string> {
  const known = models.get(kind);
  if (known && known.until > Date.now()) return known.id;
  const row = await rows(admin.from('model_versions').select('id').eq('kind', kind).eq('status', 'active').order('version', { ascending: false }).limit(1).maybeSingle());
  if (!row) return fail(503, 'This part is not switched on yet. The database update is missing.');
  models.set(kind, { id: row.id, until: Date.now() + 60_000 });
  return row.id;
}

/** Only organizations that Trustedin has approved can issue strong proof. Others count less than an endorsed skill. */
export async function issuerStrength(admin: SupabaseClient, source: Source, orgId: number | null, supervised = true): Promise<number> {
  const base = source === 'assessment' && !supervised ? UNSUPERVISED_TEST : STRENGTH[source];
  if (orgId === null) return base;
  const org = await rows(admin.from('organizations').select('partner_status, customer_status').eq('id', orgId).maybeSingle());
  return org?.customer_status === 'active' || org?.partner_status === 'approved' ? base : Math.min(base, 0.2);
}
export async function addEvidence(admin: SupabaseClient, proof: { person_id: string; skill_id: string; level: number; source: Source; strength: number; issuer_org_id?: number | null; issuer_id: string | null; proof_ref?: string | null; origin: string; months?: number }) {
  if (proof.issuer_id === proof.person_id && proof.strength > STRENGTH.self) fail(403, 'You cannot confirm your own skill.');
  const { months, ...row } = proof;
  const expires_at = months ? new Date(Date.now() + months * 30.4375 * 86400000).toISOString() : null;
  const { error } = await admin.from('evidence').insert({ ...row, level: Math.round(Math.min(5, Math.max(0, proof.level)) * 10) / 10, expires_at });
  if (error && error.code !== '23505') throw error; // 23505: this proof is already saved
}

/** Employees who agreed that the company may use their skills for training and career planning. */
export async function agreedEmployees(ctx: Ctx, orgId: number) {
  const links = await all<any>(() => ctx.admin.from('org_member_links').select('user_id, team, role_profile_id, relation, profiles!org_member_links_user_id_fkey(full_name, username, headline)').eq('organization_id', orgId).eq('status', 'accepted').order('user_id'));
  // Every row, oldest first: a cut-off list would miss the newest withdrawals.
  const log = await all<any>(() => ctx.admin.from('consents').select('person_id, granted').eq('organization_id', orgId).eq('purpose', 'development').order('id'));
  const agreed = new Map(log.map((row) => [row.person_id, row.granted]));
  return links.map((link) => ({ id: link.user_id as string, team: link.team as string | null, role_profile_id: link.role_profile_id as string | null, relation: link.relation as string, name: link.profiles?.full_name || 'Member', username: link.profiles?.username, headline: link.profiles?.headline, agreed: link.relation === 'employee' && agreed.get(link.user_id) === true }));
}

/** Answers an appeal. Whoever made the first decision, and the person who appealed, cannot answer it. */
export async function settleAppeal(ctx: Ctx, appealId: unknown, status: unknown, message: unknown, orgId?: number) {
  const answer = text(message, 3000);
  if (!['upheld', 'dismissed'].includes(status as string) || answer.length < 10) fail(400, 'Choose an answer and explain it in a sentence or two.');
  let query = ctx.admin.from('appeals').select('*').eq('id', id(appealId)).eq('status', 'open');
  if (orgId !== undefined) query = query.eq('organization_id', orgId);
  const appeal = await rows<any>(query.maybeSingle()) ?? fail(404, 'Not found.');
  const deciders = await rows<string[]>(ctx.admin.rpc('appeal_deciders', { p_subject: appeal.subject, p_ref: appeal.subject_ref, p_person: appeal.person_id }));
  if ([appeal.original_decider, appeal.person_id, ...(deciders || [])].includes(ctx.user.id)) fail(403, 'Someone who did not make the first decision has to answer this.');
  await rows(ctx.admin.from('appeals').update({ status, answer, decided_by: ctx.user.id, decided_at: new Date().toISOString() }).eq('id', appeal.id));
  // Proof that turned out to be wrong stops counting at once.
  if (status === 'upheld' && appeal.subject === 'skill') await rows(ctx.admin.from('evidence').update({ status: 'withdrawn' }).eq('id', appeal.subject_ref));
  if (status === 'upheld' && appeal.subject === 'assessment') await rows(ctx.admin.from('evidence').update({ status: 'withdrawn' }).in('origin', [`attempt:${appeal.subject_ref}`, `attempt:${appeal.subject_ref}:watched`]));
  await notify(ctx.admin, appeal.person_id, 'appeal_answered', ctx.user.id);
}

// ------------------------------------------------------------ fit
export async function jobRequirements(admin: SupabaseClient, jobId: number): Promise<Requirement[]> {
  return (await rows<any[]>(admin.from('job_requirements').select('skill_id, min_level, importance, must_have, reason').eq('job_id', jobId).order('importance', { ascending: false }).order('skill_id')))
    .map((row) => ({ ...row, min_level: Number(row.min_level) }));
}
export type PersonFit = Fit & { rules: RuleAnswer[] };
export async function fitFor(admin: SupabaseClient, job: Job, requirements: Requirement[], people: string[], save = false): Promise<Map<string, PersonFit>> {
  const [states, similar, history, prefs] = await Promise.all([
    computeStates(admin, people, save), similarSkills(admin, requirements.map((need) => need.skill_id)),
    byIds(people, (group) => admin.from('experiences').select('user_id, title, start_date, end_date').in('user_id', group).order('id')),
    byIds(people, (group) => admin.from('candidate_preferences').select('*').in('person_id', group).order('person_id')),
  ]);
  const wanted = new Map<string, Preferences>(prefs.map((row: any) => [row.person_id, row]));
  return new Map(people.map((person) => {
    const me = wanted.get(person) || null;
    const experience = relatedExperience(history.filter((row: any) => row.user_id === person), job);
    return [person, { ...jobFit(requirements, states.get(person)!, similar, experience, candidateFit(job, me)), rules: checkRules(job.fixed_rules || {}, me) }];
  }));
}
/** Compares everyone who may be compared with the job, and keeps the result with the requirements it was based on. */
export async function runMatch(admin: SupabaseClient, job: Job, actor: string | null) {
  const requirements = await jobRequirements(admin, job.id);
  if (!requirements.length) return null;
  const pool = await rows<{ person_id: string; applied: boolean }[]>(admin.rpc('match_pool', { p_job: job.id }));
  const fits = await fitFor(admin, job, requirements, pool.map((row) => row.person_id));
  const run = await rows<{ id: string }>(admin.from('match_runs').insert({ job_id: job.id, model_id: await modelId(admin, 'matching'), requirements, people: pool.length, created_by: actor }).select('id').single());
  const results = [...fits].map(([person_id, fit]) => ({ run_id: run.id, job_id: job.id, person_id, fit_low: fit.low, fit_high: fit.high, candidate_fit: fit.candidate, reasons: { lines: fit.lines, rules: fit.rules, experience: fit.experience, mutual: fit.mutual }, open_checks: fit.checks }));
  for (let i = 0; i < results.length; i += 200) await rows(admin.from('match_results').insert(results.slice(i, i + 200)));
  return run.id;
}
/** Open jobs the person may see, with their requirements. */
export async function visibleJobs(admin: SupabaseClient, person: string) {
  const [jobs, inside] = await Promise.all([
    all<Job & { organizations: { name: string } | null }>(() => admin.from('jobs').select(`${JOB}, organizations(name)`).eq('status', 'open').order('created_at', { ascending: false }).order('id'), 2000),
    employerOf(admin, person),
  ]);
  const open = jobs.filter((job) => job.recruiter_id !== person && (!job.internal_only || inside.includes(Number(job.organization_id))));
  const needs = await byIds(open.map((job) => String(job.id)), (group) => admin.from('job_requirements').select('job_id, skill_id, min_level, importance, must_have').in('job_id', group).order('job_id').order('skill_id'));
  const map = new Map<number, Requirement[]>();
  for (const row of needs) map.set(Number(row.job_id), [...(map.get(Number(row.job_id)) || []), { ...row, min_level: Number(row.min_level) }]);
  return open.filter((job) => map.has(Number(job.id))).map((job) => ({ job, requirements: map.get(Number(job.id))! }));
}
const middle = (fit: Pick<Fit, 'low' | 'high'>) => (fit.low + fit.high) / 2;

/** Jobs, skills, career moves and courses for one person. Things they said no to stay hidden. */
export async function buildSuggestions(admin: SupabaseClient, person: string) {
  const [open, states, applied, history, prefs, roles, roleNeeds] = await Promise.all([
    visibleJobs(admin, person), computeStates(admin, [person]),
    rows<any[]>(admin.from('job_applications').select('job_id').eq('candidate_id', person).limit(1000)),
    rows<any[]>(admin.from('experiences').select('title, start_date, end_date').eq('user_id', person).limit(200)),
    rows<any>(admin.from('candidate_preferences').select('*').eq('person_id', person).maybeSingle()),
    rows<any[]>(admin.from('role_profiles').select('id, name, name_fr, name_ar').is('organization_id', null).limit(500)),
    all<any>(() => admin.from('role_requirements').select('role_profile_id, skill_id, min_level, importance, must_have').order('role_profile_id').order('skill_id')),
  ]);
  const mine: States = states.get(person)!;
  const similar = await similarSkills(admin, open.flatMap((item) => item.requirements.map((need) => need.skill_id)));
  const done = new Set(applied.map((row) => Number(row.job_id)));
  const jobs = diversify(open.filter((item) => !done.has(Number(item.job.id))).map(({ job, requirements }) => {
    const fit = jobFit(requirements, mine, similar, relatedExperience(history, job), candidateFit(job, prefs));
    return { job, fit, employer: String(job.organization_id ?? job.recruiter_id) };
  }).filter((item) => middle(item.fit) >= 35).sort((a, b) => b.fit.mutual - a.fit.mutual || Number(b.job.id) - Number(a.job.id))).slice(0, 12);
  const next = nextSkills(open.map(({ job, requirements }) => ({ id: Number(job.id), requirements })), mine).slice(0, 5);
  const careers = roles.map((role) => {
    const needs = roleNeeds.filter((row) => row.role_profile_id === role.id).map((row) => ({ ...row, min_level: Number(row.min_level) }));
    return { role, needs, fit: jobFit(needs, mine, new Map(), null, null) };
  }).filter((item) => item.needs.length && item.fit.lines.some((line) => line.level !== null)).sort((a, b) => middle(b.fit) - middle(a.fit)).slice(0, 4);
  const courses = next.length ? await rows<any[]>(admin.from('learning_items').select('id, title, provider, url, lang, method, skill_id, level_from, level_to, hours, cost, currency, sponsored').is('organization_id', null).in('skill_id', next.map((n) => n.skill_id)).limit(200)) : [];
  const useful = courses.filter((course) => { const level = mine.get(course.skill_id)?.level ?? 0; return level >= Number(course.level_from) - 0.5 && level < Number(course.level_to); })
    .sort((a, b) => Number(a.cost) - Number(b.cost) || Number(a.hours) - Number(b.hours)).slice(0, 6);
  const found = [
    ...jobs.map(({ job, fit }) => ({ kind: 'job', ref: String(job.id), title: job.title, score: fit.mutual, reasons: { low: fit.low, high: fit.high, candidate: fit.candidate, employer: (job as any).organizations?.name || null, location: job.location, met: fit.lines.filter((l) => l.verdict === 'meets').map((l) => l.skill_id), gaps: fit.lines.filter((l) => l.verdict !== 'meets').map((l) => l.skill_id), internal: job.internal_only } })),
    ...next.map((n) => ({ kind: 'skill', ref: n.skill_id, title: 'skill', score: n.score, reasons: { jobs: n.jobs.length, target: n.target, level: mine.get(n.skill_id)?.level ?? null } })),
    ...careers.map(({ role, fit }) => ({ kind: 'career', ref: role.id, title: role.name, score: middle(fit), reasons: { fr: role.name_fr, ar: role.name_ar, low: fit.low, high: fit.high, gaps: fit.lines.filter((l) => l.verdict !== 'meets').map((l) => l.skill_id) } })),
    ...useful.map((course) => ({ kind: 'training', ref: course.id, title: course.title, score: 1, reasons: course })),
  ];
  const saved = await all<any>(() => admin.from('recommendations').select('id, kind, ref, status, created_at').eq('person_id', person).order('id'));
  const known = new Map(saved.map((row) => [`${row.kind}:${row.ref}`, row]));
  const fresh = found.filter((item) => known.get(`${item.kind}:${item.ref}`)?.status !== 'dismissed');
  // Old suggestions nobody acted on go away; answers such as "not for me" are kept.
  const keep = new Set(fresh.map((item) => `${item.kind}:${item.ref}`));
  const stale = saved.filter((row) => ['new', 'seen'].includes(row.status) && !keep.has(`${row.kind}:${row.ref}`)).map((row) => row.id);
  if (stale.length) await rows(admin.from('recommendations').delete().in('id', stale.slice(0, 200)));
  if (!fresh.length) return [];
  return rows<any[]>(admin.from('recommendations').upsert(fresh.map((item) => ({ person_id: person, ...item, updated_at: new Date().toISOString() })), { onConflict: 'person_id,kind,ref' }).select('id, kind, ref, title, score, reasons, status').order('score', { ascending: false }));
}

// ------------------------------------------------------------ events
/** Works through waiting events. A failed one is tried again later; after six tries an admin sees it. */
export async function processEvents(admin: SupabaseClient, limit = 50): Promise<{ done: number; failed: number }> {
  const events = await rows<any[]>(admin.rpc('claim_events', { p_limit: limit }));
  let done = 0; let failed = 0; const matched = new Set<number>();
  const finish = async (event: any, work: () => Promise<unknown>) => {
    let problem: string | null = null;
    try { await work(); done += 1; }
    catch (error: any) { problem = String(error?.message || error).slice(0, 400); failed += 1; console.error(`Event ${event.id} (${event.type}) failed:`, problem); }
    await rows(admin.rpc('finish_event', { p_id: event.id, p_error: problem }));
  };
  const proof = events.filter((event) => /^evidence\./.test(event.type) && event.payload?.person_id);
  const others = events.filter((event) => !proof.includes(event)); const isHire = (event: any) => event.type === 'application.stage_changed';
  // A new hire does not wait behind the rest.
  for (const event of others.filter(isHire)) await finish(event, async () => { if (event.payload?.stage === 'hired') await startOnboarding(admin, Number(event.payload.job_id), event.payload.person_id); });
  // Each person is calculated once, so no two calculations write the same levels. One person's problem stays with that person.
  const refreshed = new Map<string, { error: unknown } | null>();
  await inParallel([...new Set(proof.map((event) => event.payload.person_id as string))], AT_ONCE, async (person) => {
    refreshed.set(person, await computeStates(admin, [person]).then(() => null, (error) => ({ error })));
  });
  await inParallel(proof, AT_ONCE, (event) => finish(event, async () => {
    const { person_id: person, skill_id: skill } = event.payload; const problem = refreshed.get(person);
    if (problem) throw problem.error;
    if (skill) await proveLearning(admin, person, skill);
  }));
  // One at a time: matching saves the levels of many people, and two jobs can share people.
  for (const event of others.filter((event) => !isHire(event))) await finish(event, async () => {
    const jobId = event.payload?.job_id;
    if (!['job.published', 'job.requirements_changed'].includes(event.type) || matched.has(Number(jobId))) return;
    const job = await rows<Job | null>(admin.from('jobs').select(JOB).eq('id', jobId).maybeSingle());
    if (job?.status === 'open') await runMatch(admin, job, null);
    matched.add(Number(jobId));
  });
  return { done, failed };
}
/** How many people or events the worker handles at the same time. */
const AT_ONCE = 8;
/** Runs the work for every item, a few at a time. After an error nothing new starts, and the error is thrown once running work has ended. */
export async function inParallel<T>(items: T[], size: number, work: (item: T) => Promise<unknown>): Promise<void> {
  const waiting = [...items]; const errors: unknown[] = [];
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (waiting.length && !errors.length) { try { await work(waiting.shift()!); } catch (error) { errors.push(error); } }
  }));
  if (errors.length) throw errors[0];
}
/** Finishing a course proves nothing. A plan is proven only by strong new proof at the target level. */
async function proveLearning(admin: SupabaseClient, person: string, skill: string) {
  const plans = await rows<any[]>(admin.from('learning_plans').select('id, organization_id, target_level, created_at').eq('person_id', person).eq('skill_id', skill).in('status', ['planned', 'started', 'completed']));
  for (const plan of plans) {
    // Someone who took their agreement back no longer shares new levels with the company.
    if (plan.organization_id && !(await rows<boolean>(admin.rpc('has_consent', { p_person: person, p_purpose: 'development', p_org: plan.organization_id })))) continue;
    const proof = await rows<any[]>(admin.from('evidence').select('level').eq('person_id', person).eq('skill_id', skill).eq('status', 'active').gte('strength', 0.5).gt('observed_at', plan.created_at).order('observed_at', { ascending: false }).limit(1));
    if (proof[0]) await rows(admin.from('learning_plans').update({ level_after: proof[0].level, ...(Number(proof[0].level) >= Number(plan.target_level) ? { status: 'proven' } : {}) }).eq('id', plan.id));
  }
}
/** A first 30, 60 and 90 day plan for a new colleague, built from the gaps found while hiring. */
export async function startOnboarding(admin: SupabaseClient, jobId: number, person: string) {
  const job = await rows<Job | null>(admin.from('jobs').select(JOB).eq('id', jobId).maybeSingle());
  if (!job?.organization_id) return;
  const requirements = await jobRequirements(admin, jobId);
  const gaps = requirements.length ? (await fitFor(admin, job, requirements, [person])).get(person)!.lines.filter((line) => line.verdict !== 'meets') : [];
  const tasks = [
    { id: 'start', day: 30, title: 'Meet the team, the tools and the goals of the role', skill_id: null, done: false },
    ...gaps.slice(0, 6).map((line, i) => ({ id: `gap${i}`, day: line.verdict === 'below' ? 90 : 60, title: line.verdict === 'unknown' ? 'Check this skill at work' : 'Practise this skill with a coach', skill_id: line.skill_id, done: false })),
    { id: 'review', day: 90, title: 'Review the first 90 days together', skill_id: null, done: false },
  ];
  const { error } = await admin.from('onboarding_plans').insert({ organization_id: job.organization_id, person_id: person, job_id: jobId, starts_on: new Date().toISOString().slice(0, 10), tasks });
  if (error && error.code !== '23505') throw error;
}
/** Runs a few events right after a change so people see the result at once. The scheduled worker does the rest. */
export const nudge = (admin: SupabaseClient) => processEvents(admin, 10).catch((error) => console.error('Events wait for the next run:', error?.message));

/** People who can open the answers of a test cannot take it. */
export async function seesAnswers(admin: SupabaseClient, person: string, orgId: number | null): Promise<boolean> {
  if (orgId === null) return (await rows<any>(admin.from('profiles').select('role').eq('id', person).maybeSingle()))?.role === 'admin';
  return ['owner', 'recruiter'].includes(await rows<string>(admin.rpc('org_role', { p_org: orgId, p_user: person })));
}
