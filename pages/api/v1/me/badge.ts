import { randomBytes } from 'crypto';
import { getBaseUrl } from '@/lib/baseUrl';
import { badgeJwt, signingKey } from '@/lib/moat/badge';
import { PROOF } from '@/lib/moat/server';
import { isStrong } from '@/lib/moat/rules';
import { fail, id, route, rows, skillNames } from '@/lib/platform/server';

/** Turns one of the member's own strong proofs into a signed Open Badge. */
export default route({
  POST: async ({ admin, user, body }) => {
    const base = getBaseUrl(); const key = signingKey();
    if (!key || !base) return fail(503, 'Badges are not switched on yet.');
    const proof = await rows<any>(admin.from('evidence').select(PROOF).eq('id', id(body.evidence_id)).eq('person_id', user.id).maybeSingle());
    if (!proof || !isStrong(proof)) return fail(404, 'Only a valid proof that someone else checked can become a badge.');
    if (!user.email) return fail(400, 'Your account needs an email address first.');
    const { error } = await admin.from('badges').insert({ person_id: user.id, evidence_id: proof.id, salt: randomBytes(16).toString('hex') });
    if (error && error.code !== '23505') throw error; // 23505: made before, and the same badge is given again
    const badge = await rows<any>(admin.from('badges').select('id, status_index, salt').eq('evidence_id', proof.id).single());
    const [names, profile] = await Promise.all([skillNames(admin, [proof.skill_id]), rows<any>(admin.from('profiles').select('full_name').eq('id', user.id).single())]);
    const name = names[proof.skill_id].en;
    return {
      file: `trustedin-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'skill'}.jwt`,
      badge: badgeJwt({ id: badge.id, index: badge.status_index, salt: badge.salt, email: user.email, name: body.with_name === true ? profile.full_name : null, skill: { id: proof.skill_id, name }, level: Number(proof.level), source: proof.source, issuer: proof.organizations?.name ?? null, observed_at: proof.observed_at, expires_at: proof.expires_at }, key, base),
    };
  },
});
