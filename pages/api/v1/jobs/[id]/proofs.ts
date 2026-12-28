import { factShare, isOutside } from '@/lib/moat/rules';
import { publicProof, strongProofs } from '@/lib/moat/server';
import { fail, id, jobRequirements, managedJob, route, rows, skillNames, text } from '@/lib/platform/server';

/** For every applicant and needed skill: the strong proofs made elsewhere, and whether the employer used them instead of its own test. */
export default route({
  GET: async (ctx) => {
    const job = await managedJob(ctx, ctx.query.id); const { admin } = ctx;
    const [needs, applicants, choices] = await Promise.all([
      jobRequirements(admin, job.id),
      rows<any[]>(admin.from('job_applications').select('candidate_id, status, profiles(full_name)').eq('job_id', job.id).neq('status', 'rejected').order('created_at').limit(200)),
      rows<any[]>(admin.from('proof_choices').select('person_id, skill_id, choice, reason').eq('job_id', job.id).limit(1000)),
    ]);
    const people = [...new Map(applicants.map((row) => [row.candidate_id as string, row])).values()]; const proofs: any[] = [];
    for (let i = 0; i < people.length; i += 40) proofs.push(...await strongProofs(admin, people.slice(i, i + 40).map((row) => row.candidate_id)));
    const wanted = new Set(needs.map((need) => need.skill_id)); const outside = proofs.filter((proof) => wanted.has(proof.skill_id) && isOutside(proof, job.organization_id));
    return {
      job: { id: job.id, title: job.title }, needs, names: await skillNames(admin, [...wanted]), share: factShare(choices.filter((row) => row.choice === 'accepted').length, choices.length, 1), choices: choices.length,
      people: people.map((row) => ({
        id: row.candidate_id, name: row.profiles?.full_name || 'Member', stage: row.status,
        skills: needs.map((need) => ({ skill_id: need.skill_id, needed: need.min_level, proofs: outside.filter((proof) => proof.person_id === row.candidate_id && proof.skill_id === need.skill_id).map(publicProof), choice: choices.find((c) => c.person_id === row.candidate_id && c.skill_id === need.skill_id) || null })).filter((skill) => skill.proofs.length || skill.choice),
      })).filter((person) => person.skills.length),
    };
  },
  POST: async (ctx) => {
    const job = await managedJob(ctx, ctx.query.id); const { admin, user, body } = ctx; const person = id(body.person); const skill = id(body.skill);
    if (!['accepted', 'retested'].includes(body.choice)) fail(400, 'Choose an answer.');
    if (person === user.id) fail(403, 'You cannot decide about yourself.');
    const [applied, needs, all] = await Promise.all([
      rows<any[]>(admin.from('job_applications').select('id').eq('job_id', job.id).eq('candidate_id', person).limit(1)), jobRequirements(admin, job.id), strongProofs(admin, [person]),
    ]);
    if (!applied.length || !needs.some((need) => need.skill_id === skill)) fail(404, 'Not found.');
    const proofs = all.filter((proof) => proof.skill_id === skill && isOutside(proof, job.organization_id));
    if (!proofs.length) fail(409, 'There is no valid proof from elsewhere for this skill any more.');
    await rows(admin.from('proof_choices').upsert({
      job_id: job.id, organization_id: job.organization_id, person_id: person, skill_id: skill, choice: body.choice, evidence_ids: proofs.map((proof) => proof.id),
      issuer_org_ids: [...new Set(proofs.map((proof) => proof.issuer_org_id).filter(Boolean))], reason: text(body.reason, 500) || null, decided_by: user.id, updated_at: new Date().toISOString(),
    }, { onConflict: 'job_id,person_id,skill_id' }));
    return { ok: true };
  },
});
