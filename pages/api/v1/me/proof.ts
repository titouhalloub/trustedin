import { randomBytes } from 'crypto';
import { hashToken } from '@/lib/clientProfile';
import { signingKey } from '@/lib/moat/badge';
import { identityOf, publicProof, strongProofs, uuids } from '@/lib/moat/server';
import { computeStates, fail, id, number, route, rows, skillId, skillNames, text, type Ctx } from '@/lib/platform/server';

/** Approved partners the member is linked with, through an invitation or an accepted request. */
async function partnersOf({ admin, user }: Ctx): Promise<{ id: number; name: string }[]> {
  const [links, claims] = await Promise.all([
    rows<any[]>(admin.from('org_member_links').select('organizations(id, name, partner_status)').eq('user_id', user.id).eq('status', 'accepted').limit(200)),
    rows<any[]>(admin.from('org_imported_candidates').select('organizations(id, name, partner_status)').eq('claimed_by', user.id).eq('status', 'claimed').limit(200)),
  ]);
  const orgs = [...links, ...claims].map((row) => row.organizations).filter((org) => org?.partner_status === 'approved');
  return [...new Map(orgs.map((org) => [Number(org.id), { id: Number(org.id), name: org.name as string }])).values()];
}
const badgesOn = () => { try { return !!signingKey(); } catch { return false; } };

/** The member's own side of the proof network: links to share, partner checks, badges and the identity result. */
export default route({
  GET: async (ctx) => {
    const { admin, user } = ctx;
    const [states, shares, requests, partners, strong, identity] = await Promise.all([
      computeStates(admin, [user.id], false),
      rows<any[]>(admin.from('proof_shares').select('id, label, skill_ids, show_name, show_identity, views, last_viewed_at, created_at, expires_at, revoked_at').eq('person_id', user.id).is('revoked_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(50)),
      rows<any[]>(admin.from('partner_requests').select('id, skill_id, level, status, answer, created_at, decided_at, organizations(name)').eq('person_id', user.id).order('created_at', { ascending: false }).limit(50)),
      partnersOf(ctx), strongProofs(admin, [user.id]), identityOf(admin, user.id),
    ]);
    const mine = [...states.get(user.id)!].map(([skill_id, state]) => ({ skill_id, level: state.level, confidence: state.confidence })).sort((a, b) => b.confidence - a.confidence);
    return {
      skills: mine, shares, requests, partners, identity, badges_on: badgesOn(), badges: strong.map((row) => ({ id: row.id, skill_id: row.skill_id, ...publicProof(row) })),
      names: await skillNames(admin, [...mine.map((row) => row.skill_id), ...requests.map((row) => row.skill_id), ...shares.flatMap((row) => row.skill_ids)]),
    };
  },
  POST: async (ctx) => {
    const { admin, user, body } = ctx;
    if (body.action === 'share') {
      const states = (await computeStates(admin, [user.id], false)).get(user.id)!; const skill_ids = uuids(body.skills, 30).filter((skill) => states.has(skill));
      const label = text(body.label, 80); const days = number(body.days, 1, 365) ?? 30;
      if (!skill_ids.length || !label) fail(400, 'Choose at least one skill and write who the link is for.');
      const { count } = await admin.from('proof_shares').select('id', { count: 'exact', head: true }).eq('person_id', user.id).is('revoked_at', null).gt('expires_at', new Date().toISOString());
      if ((count || 0) >= 20) fail(400, 'You have 20 links that still work. Stop one first.');
      const token = randomBytes(32).toString('hex'); // only its hash is stored, so the link is shown once
      await rows(admin.from('proof_shares').insert({ person_id: user.id, token_hash: hashToken(token), label, skill_ids, show_name: body.show_name !== false, show_identity: body.show_identity === true, expires_at: new Date(Date.now() + Math.round(days) * 86400000).toISOString() }));
      return { path: `/proof/${token}` };
    }
    if (body.action === 'request') {
      const partner = (await partnersOf(ctx)).find((org) => org.id === Number(body.partner)) ?? fail(403, 'Choose a partner you are linked with.');
      const skill = await skillId(admin, body.skill) ?? fail(400, 'Choose a skill.'); const level = number(body.level, 1, 5) ?? fail(400, 'Choose a level.');
      const { error } = await admin.from('partner_requests').insert({ partner_org_id: partner.id, person_id: user.id, skill_id: skill, level, message: text(body.message, 500) || null });
      if (error?.code === '23505') fail(409, 'You already asked this partner about this skill.');
      if (error) throw error;
      return { ok: true };
    }
    return fail(400, 'Unknown action.');
  },
  DELETE: async ({ admin, user, query }) => {
    const done = query.share
      ? await rows(admin.from('proof_shares').update({ revoked_at: new Date().toISOString() }).eq('id', id(query.share)).eq('person_id', user.id).is('revoked_at', null).select('id').maybeSingle())
      : await rows(admin.from('partner_requests').update({ status: 'withdrawn', decided_at: new Date().toISOString() }).eq('id', id(query.request)).eq('person_id', user.id).eq('status', 'waiting').select('id').maybeSingle());
    return done ? { ok: true } : fail(404, 'Not found.');
  },
});
