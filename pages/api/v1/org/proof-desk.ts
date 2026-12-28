import { publicResults, type ResultRow } from '@/lib/moat/rules';
import { all, day, fail, id, notify, nudge, number, orgRole, route, rows, skillId, skillNames, text, type Ctx } from '@/lib/platform/server';

async function partner(ctx: Ctx, org: unknown) {
  const { orgId } = await orgRole(ctx, org);
  const row = await rows<any>(ctx.admin.from('organizations').select('partner_status').eq('id', orgId).maybeSingle());
  return row?.partner_status === 'approved' ? orgId : fail(403, 'Your organization is not an approved partner yet.');
}
const PROBLEMS: Record<string, string> = {
  UNKNOWN_SKILL: 'Choose a skill.', OWN_SKILL: 'You cannot confirm your own skill.', NOT_LINKED: 'This person is not linked with you.',
  BAD_VALUES: 'Check the level and the dates.', REQUEST_CLOSED: 'This request is already closed.', ALREADY_THERE: 'This proof already exists.',
};

/** Where a training centre or other partner confirms people, renews or withdraws proofs, and sees how the group is doing. */
export default route({
  GET: async (ctx) => {
    const orgId = await partner(ctx, ctx.query.org); const { admin } = ctx; const year = number(ctx.query.year, 2020, 2100) ?? new Date().getFullYear();
    const [requests, links, claims, proofs, results] = await Promise.all([
      rows<any[]>(admin.from('partner_requests').select('id, person_id, skill_id, level, message, created_at, profiles!partner_requests_person_id_fkey(full_name)').eq('partner_org_id', orgId).eq('status', 'waiting').order('created_at').limit(500)),
      all<any>(() => admin.from('org_member_links').select('user_id, profiles!org_member_links_user_id_fkey(full_name)').eq('organization_id', orgId).eq('status', 'accepted').order('user_id'), 5000),
      all<any>(() => admin.from('org_imported_candidates').select('claimed_by, full_name').eq('organization_id', orgId).eq('status', 'claimed').not('claimed_by', 'is', null).order('claimed_by'), 5000),
      all<any>(() => admin.from('partner_credentials').select('id, candidate_id, skill_id, title, level, observed_on, expires_at, created_at').eq('partner_org_id', orgId).is('revoked_at', null).neq('kind', 'placement').order('created_at', { ascending: false }).order('id'), 5000),
      rows<ResultRow[]>(admin.rpc('partner_results', { p_org: orgId, p_year: Math.round(year) })),
    ]);
    const people = new Map<string, string>([...claims.map((row): [string, string] => [row.claimed_by, row.full_name || 'Member']), ...links.map((row): [string, string] => [row.user_id, row.profiles?.full_name || 'Member'])]);
    const shown = publicResults(results);
    return {
      requests: requests.map(({ profiles, ...row }) => ({ ...row, name: profiles?.full_name || 'Member' })),
      people: [...people].map(([key, name]) => ({ id: key, name })).sort((a, b) => a.name.localeCompare(b.name)),
      proofs: proofs.map((row) => ({ ...row, name: people.get(row.candidate_id) || 'Member', candidate_id: undefined })), year, results: shown,
      names: await skillNames(admin, [...requests, ...proofs, ...shown].map((row) => row.skill_id).filter(Boolean) as string[]),
    };
  },
  POST: async (ctx) => {
    const orgId = await partner(ctx, ctx.body.organization_id); const { admin, user, body } = ctx;
    if (!Array.isArray(body.rows) || !body.rows.length || body.rows.length > 200) return fail(400, 'Choose between 1 and 200 people.');
    const seen = body.observed_on ? day(body.observed_on) ?? fail(400, 'Check the level and the dates.') : null; const months = number(body.months, 1, 60) ?? 24;
    const known = new Map<string, string | null>(); // the same skill is looked up once
    for (const row of body.rows) { const name = String(row?.skill ?? body.skill ?? '').slice(0, 100); if (!known.has(name)) known.set(name, await skillId(admin, name)); }
    const list = body.rows.map((row: any) => ({ person_id: String(row?.person_id ?? ''), skill_id: known.get(String(row?.skill ?? body.skill ?? '').slice(0, 100)), level: number(row?.level ?? body.level, 1, 5), request_id: row?.request_id || null, months: Math.round(months), ...(seen ? { observed_on: seen } : {}) }));
    const answers = await rows<any[]>(admin.rpc('partner_confirm', { p_org: orgId, p_by: user.id, p_rows: list }));
    for (const person of new Set(answers.filter((row) => row.ok).map((row) => row.person_id as string))) await notify(admin, person, 'proof_confirmed', user.id);
    await nudge(admin);
    return { confirmed: answers.filter((row) => row.ok).length, problems: answers.filter((row) => !row.ok).map((row) => ({ person_id: row.person_id, error: PROBLEMS[row.problem] || 'That did not work' })) };
  },
  PATCH: async (ctx) => {
    const orgId = await partner(ctx, ctx.body.organization_id); const answer = text(ctx.body.answer, 500);
    if (answer.length < 5) fail(400, 'Write a short reason for the person.');
    const row = await rows<any>(ctx.admin.from('partner_requests').update({ status: 'declined', answer, decided_by: ctx.user.id, decided_at: new Date().toISOString() }).eq('id', id(ctx.body.request_id)).eq('partner_org_id', orgId).eq('status', 'waiting').select('person_id').maybeSingle()) ?? fail(404, 'Not found.');
    await notify(ctx.admin, row.person_id, 'proof_answer', ctx.user.id);
    return { ok: true };
  },
  /** The proof stops counting at once, also in links the person has shared and in their badge. */
  DELETE: async (ctx) => {
    const orgId = await partner(ctx, ctx.body.organization_id); const reason = text(ctx.body.reason, 300);
    if (reason.length < 5 || reason === 'replaced') fail(400, 'Write a short reason for the person.');
    const row = await rows<any>(ctx.admin.from('partner_credentials').update({ revoked_at: new Date().toISOString(), revoke_reason: reason }).eq('id', id(ctx.body.id)).eq('partner_org_id', orgId).neq('kind', 'placement').is('revoked_at', null).select('candidate_id').maybeSingle()) ?? fail(404, 'Not found.');
    await notify(ctx.admin, row.candidate_id, 'proof_answer', ctx.user.id);
    await nudge(ctx.admin);
    return { ok: true };
  },
});
