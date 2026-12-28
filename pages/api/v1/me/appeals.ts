import { fail, id, number, route, rows, text } from '@/lib/platform/server';

/** Asks for another person to look again at a skill level, a match, a test, a decision or the Trust Score. */
export default route({
  GET: async ({ admin, user }) => ({
    appeals: await rows(admin.from('appeals').select('id, subject, subject_ref, message, status, due_on, answer, created_at, decided_at').eq('person_id', user.id).order('created_at', { ascending: false }).limit(100)),
    decisions: await rows(admin.from('outcomes').select('job_id, value, created_at, jobs(title)').eq('person_id', user.id).eq('kind', 'decision').order('id', { ascending: false }).limit(50)),
  }),
  POST: async ({ admin, user, body }) => {
    const message = text(body.message, 3000);
    if (message.length < 10) fail(400, 'Explain in a sentence or two what should be looked at again.');
    if (!['skill', 'match', 'trust', 'decision', 'assessment'].includes(body.subject)) fail(400, 'Choose what this is about.');
    const row: any = { person_id: user.id, subject: body.subject, subject_ref: 'me', message };
    if (body.subject === 'decision' || body.subject === 'match') {
      const jobId = number(body.ref, 1, 1e15);
      const application = jobId && await rows<any>(admin.from('job_applications').select('job_id, jobs(organization_id, recruiter_id)').eq('job_id', jobId).eq('candidate_id', user.id).limit(1).maybeSingle());
      if (!application) return fail(404, 'You did not apply to this job.');
      const last = await rows<any>(admin.from('outcomes').select('decided_by').eq('job_id', jobId).eq('person_id', user.id).eq('kind', 'decision').order('id', { ascending: false }).limit(1).maybeSingle());
      Object.assign(row, { subject_ref: String(jobId), organization_id: application.jobs?.organization_id ?? null, original_decider: last?.decided_by ?? application.jobs?.recruiter_id ?? null });
    } else if (body.subject === 'assessment') {
      const attempt = await rows<any>(admin.from('assessment_attempts').select('id, scored_by, assessments(organization_id)').eq('id', id(body.ref)).eq('person_id', user.id).maybeSingle());
      if (!attempt) return fail(404, 'Test not found.');
      Object.assign(row, { subject_ref: attempt.id, organization_id: attempt.assessments?.organization_id ?? null, original_decider: attempt.scored_by });
    } else if (body.subject === 'skill') {
      const proof = await rows<any>(admin.from('evidence').select('id, issuer_id, issuer_org_id').eq('id', id(body.ref)).eq('person_id', user.id).maybeSingle());
      if (!proof) return fail(404, 'Proof not found.');
      Object.assign(row, { subject_ref: proof.id, organization_id: proof.issuer_org_id, original_decider: proof.issuer_id === user.id ? null : proof.issuer_id });
    }
    row.due_on = await rows(admin.rpc('working_days_after', { p_from: new Date().toISOString().slice(0, 10), p_days: 10 }));
    const { error } = await admin.from('appeals').insert(row);
    if (error?.code === '23505') fail(409, 'You already asked for this. The answer is still on its way.');
    if (error) throw error;
    return { due_on: row.due_on };
  },
});
