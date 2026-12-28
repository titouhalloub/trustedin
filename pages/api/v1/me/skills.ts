import { randomUUID } from 'crypto';
import { STRENGTH } from '@/lib/platform/engine';
import { addEvidence, all, computeStates, fail, id, number, route, rows, skillId, skillNames, text } from '@/lib/platform/server';
import { isHttpUrl } from '@/lib/url';

/** The member's skill passport: every level with the proof behind it. */
export default route({
  GET: async ({ admin, user }) => {
    const [states, evidence, community, trust] = await Promise.all([
      computeStates(admin, [user.id]),
      all<any>(() => admin.from('evidence').select('id, skill_id, level, source, strength, observed_at, expires_at, proof_ref, status, organizations(name)').eq('person_id', user.id).in('status', ['active', 'disputed']).order('observed_at', { ascending: false }).order('id')),
      rows<number>(admin.rpc('community_score', { p_user: user.id })),
      rows<any>(admin.from('trust_score_breakdowns').select('total, shadow_total').eq('user_id', user.id).maybeSingle()),
    ]);
    const mine = states.get(user.id)!;
    const names = await skillNames(admin, [...new Set(evidence.map((row) => row.skill_id as string))]);
    return { names, community, trust, skills: [...mine].map(([skill, state]) => ({ skill_id: skill, ...state, evidence: evidence.filter((row) => row.skill_id === skill) })).sort((a, b) => b.confidence - a.confidence || b.level - a.level) };
  },
  /** A link to your own work counts like your own word until someone else has reviewed it. */
  POST: async ({ admin, user, body }) => {
    const skill = await skillId(admin, body.skill) ?? fail(400, 'Choose a skill.');
    const level = number(body.level, 0, 5) ?? fail(400, 'Choose a level from 0 to 5.');
    const link = text(body.link, 500);
    if (link && !isHttpUrl(link)) fail(400, 'Use a full web address that starts with https://.');
    // The newest claim replaces the older ones, so saying it twice does not count twice.
    await rows(admin.from('evidence').update({ status: 'replaced' }).eq('person_id', user.id).eq('skill_id', skill).eq('source', 'self').like('origin', 'own:%').eq('status', 'active'));
    await addEvidence(admin, { person_id: user.id, skill_id: skill, level, source: 'self', strength: STRENGTH.self, issuer_id: user.id, proof_ref: link || null, origin: `own:${randomUUID()}` });
    await computeStates(admin, [user.id]);
    return { ok: true };
  },
  DELETE: async ({ admin, user, query }) => {
    const row = await rows(admin.from('evidence').update({ status: 'withdrawn' }).eq('id', id(query.id)).eq('person_id', user.id).eq('source', 'self').eq('status', 'active').select('id').maybeSingle());
    if (!row) fail(404, 'You can only remove what you added yourself.');
    await computeStates(admin, [user.id]);
    return { ok: true };
  },
});
