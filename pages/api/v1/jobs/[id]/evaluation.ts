import { randomUUID } from 'crypto';
import { offerBlockers, panelSummary, type Ratings } from '@/lib/platform/engine';
import { addEvidence, all, fail, fitFor, id, issuerStrength, jobRequirements, managedJob, notify, nudge, number, route, rows, seesAnswers, skillId, skillNames, text, type Ctx, type Job } from '@/lib/platform/server';

async function candidate(ctx: Ctx, job: Job, person: unknown) {
  const personId = id(person, 'Person not found.');
  const application = await rows<any>(ctx.admin.from('job_applications').select('status, profiles(full_name, username, headline, avatar_url)').eq('job_id', job.id).eq('candidate_id', personId).limit(1).maybeSingle());
  return { personId, application: application ?? fail(404, 'This person has not applied to this job.') };
}
const kitOf = (ctx: Ctx, job: Job) => rows<any>(ctx.admin.from('interview_kits').select('id, title, questions').eq('job_id', job.id).maybeSingle());
const cardsOf = (ctx: Ctx, kitId: string, person: string) => rows<any[]>(ctx.admin.from('scorecards').select('id, assessor_id, ratings, submitted_at, profiles!scorecards_assessor_id_fkey(full_name)').eq('kit_id', kitId).eq('person_id', person).order('created_at'));

const resultSaved = async (ctx: Ctx, kitId: string, person: string) => (await rows<any[]>(ctx.admin.from('evidence').select('id').eq('person_id', person).like('origin', `interview:${kitId}:${person}:%`).limit(1))).length > 0;

/** One page for judging one person fairly: same questions, separate scores first, then a decision with a reason. */
export default route({
  GET: async (ctx) => {
    const job = await managedJob(ctx, ctx.query.id);
    const [kit, requirements] = await Promise.all([kitOf(ctx, job), jobRequirements(ctx.admin, job.id)]);
    const names = await skillNames(ctx.admin, [...requirements.map((need) => need.skill_id), ...(kit?.questions || []).map((q: any) => q.skill_id)]);
    if (!ctx.query.person) {
      const [applicants, cards] = await Promise.all([
        all<any>(() => ctx.admin.from('job_applications').select('id, candidate_id, status, profiles(full_name)').eq('job_id', job.id).order('id')),
        kit ? rows<any[]>(ctx.admin.from('scorecards').select('id').eq('kit_id', kit.id).limit(1)) : [],
      ]);
      return { job, kit, requirements, names, applicants, kit_locked: cards.length > 0 };
    }
    const { personId, application } = await candidate(ctx, job, ctx.query.person);
    const [cards, attempts, decisions, fits, tests] = await Promise.all([
      kit ? cardsOf(ctx, kit.id, personId) : [],
      rows<any[]>(ctx.admin.from('assessment_attempts').select('id, status, level, result, answers, submitted_at, supervised_by, assessments(id, title, kind, skill_id, rubric, organization_id, supervised)').eq('person_id', personId).eq('job_id', job.id).order('created_at', { ascending: false })),
      rows<any[]>(ctx.admin.from('outcomes').select('value, reason, created_at, profiles!outcomes_decided_by_fkey(full_name)').eq('job_id', job.id).eq('person_id', personId).eq('kind', 'decision').order('id', { ascending: false })),
      requirements.length ? fitFor(ctx.admin, job, requirements, [personId]) : null,
      rows<any[]>(ctx.admin.from('assessments').select('id, title, kind, skill_id').eq('status', 'active').or(`organization_id.is.null${job.organization_id ? `,organization_id.eq.${Number(job.organization_id)}` : ''}`).order('title').limit(200)),
    ]);
    const fit = fits?.get(personId) || null;
    // Other people's scores stay hidden until you have handed in your own, so nobody copies the first opinion.
    const mine = cards.find((card) => card.assessor_id === ctx.user.id); const submitted = cards.filter((card) => card.submitted_at);
    const open = !!mine?.submitted_at;
    return {
      job, kit, requirements, names: { ...names, ...(await skillNames(ctx.admin, [...attempts.map((a) => a.assessments.skill_id), ...tests.map((x) => x.skill_id)])) },
      person: { id: personId, ...application.profiles, stage: application.status }, fit, blockers: fit ? offerBlockers(fit.lines) : [],
      my_card: mine ? { ratings: mine.ratings, submitted: !!mine.submitted_at } : null, submitted: submitted.length, result_saved: !!kit && await resultSaved(ctx, kit.id, personId),
      panel: open ? { cards: submitted.map((card) => ({ name: card.profiles?.full_name, ratings: card.ratings })), summary: panelSummary((kit?.questions || []).map((q: any) => q.id), submitted.map((card) => card.ratings)) } : null,
      attempts: attempts.map(({ supervised_by, ...a }) => ({ ...a, watched: !!supervised_by, can_confirm: !supervised_by && a.status === 'scored' && a.assessments.supervised && !a.result?.late && Number(a.assessments.organization_id) === Number(job.organization_id), answers: a.assessments.kind === 'work_sample' || a.assessments.kind === 'portfolio' ? a.answers : undefined })), tests, decisions,
    };
  },
  POST: async (ctx) => {
    const { admin, user, body } = ctx; const job = await managedJob(ctx, ctx.query.id);
    if (body.action === 'kit') {
      if (!Array.isArray(body.questions) || !body.questions.length || body.questions.length > 20) return fail(400, 'Add between 1 and 20 questions.');
      const kit = await kitOf(ctx, job);
      if (kit && (await rows<any[]>(admin.from('scorecards').select('id').eq('kit_id', kit.id).limit(1))).length) return fail(409, 'Interviews have started. Everyone gets the same questions, so they can no longer change.');
      const questions: any[] = [];
      for (const q of body.questions) {
        const question = text(q?.text, 500); const skill = await skillId(admin, q?.skill_id);
        if (question.length < 5 || !skill) return fail(400, 'Give every question a text and a skill.');
        questions.push({ id: text(q.id, 40) || randomUUID(), skill_id: skill, text: question, good: text(q.good, 500), weak: text(q.weak, 500) });
      }
      await rows(admin.from('interview_kits').upsert({ ...(kit ? { id: kit.id } : {}), job_id: job.id, title: text(body.title, 160) || job.title.slice(0, 160), questions, created_by: user.id }, { onConflict: 'job_id' }));
      return { ok: true };
    }
    const { personId } = await candidate(ctx, job, body.person);
    if (personId === user.id) fail(403, 'You cannot judge your own application.');
    if (body.action === 'scorecard') {
      const kit = await kitOf(ctx, job) ?? fail(400, 'Write the interview questions first.');
      // The result is part of the person's level, so scores given after it would not be independent.
      if (await resultSaved(ctx, kit.id, personId)) fail(409, 'The interview result is already saved.');
      const ratings: Ratings = {};
      for (const q of kit.questions) {
        const score = number(body.ratings?.[q.id]?.score, 1, 5);
        if (score) ratings[q.id] = { score: Math.round(score), note: text(body.ratings[q.id].note, 1000) };
      }
      if (body.submit === true) for (const q of kit.questions) if (!ratings[q.id] || (ratings[q.id].note || '').length < 5) fail(400, 'Give every question a score and write down what the person said.');
      const before = await rows<any>(admin.from('scorecards').select('submitted_at').eq('kit_id', kit.id).eq('person_id', personId).eq('assessor_id', user.id).maybeSingle());
      if (before?.submitted_at) fail(409, 'You have already handed in your scores.');
      await rows(admin.from('scorecards').upsert({ kit_id: kit.id, job_id: job.id, person_id: personId, assessor_id: user.id, ratings, submitted_at: body.submit === true ? new Date().toISOString() : null }, { onConflict: 'kit_id,person_id,assessor_id' }));
      return { ok: true };
    }
    if (body.action === 'interview_result') {
      const kit = await kitOf(ctx, job) ?? fail(400, 'Write the interview questions first.');
      if (await resultSaved(ctx, kit.id, personId)) fail(409, 'The interview result is already saved.');
      const cards = (await cardsOf(ctx, kit.id, personId)).filter((card) => card.submitted_at);
      if (cards.length < 2) fail(409, 'Two people need to hand in their scores first.');
      if (!cards.some((card) => card.assessor_id === user.id)) fail(403, 'Only someone who took part in the interview can save the result.');
      const summary = panelSummary(kit.questions.map((q: any) => q.id), cards.map((card) => card.ratings));
      if (summary.some((line) => line.discuss) && body.discussed !== true) fail(409, 'Talk about the answers where your scores are far apart, then save.');
      const bySkill = new Map<string, number[]>();
      for (const line of summary) { const agreed = number(body.agreed?.[line.id], 1, 5) ?? line.mean; const skill = kit.questions.find((q: any) => q.id === line.id).skill_id; if (agreed) bySkill.set(skill, [...(bySkill.get(skill) || []), agreed]); }
      const strength = await issuerStrength(admin, 'interview', job.organization_id ?? -1);
      for (const [skill, scores] of bySkill) await addEvidence(admin, { person_id: personId, skill_id: skill, level: scores.reduce((a, b) => a + b, 0) / scores.length, source: 'interview', strength, issuer_org_id: job.organization_id, issuer_id: user.id, origin: `interview:${kit.id}:${personId}:${skill}`, months: 24 });
      await nudge(admin);
      return { ok: true };
    }
    if (body.action === 'invite') {
      const test = await rows<any>(admin.from('assessments').select('id, organization_id, kind, skill_id, retake_days').eq('id', id(body.assessment_id)).eq('status', 'active').maybeSingle());
      if (!test || (test.organization_id && test.organization_id !== job.organization_id)) return fail(404, 'Test not found.');
      if (test.kind === 'knowledge' || test.kind === 'language') {
        if (await seesAnswers(admin, personId, test.organization_id)) fail(409, 'This person can open the answers of this test, so they cannot take it.');
        // Without a pause, someone could repeat a test until the answers are known. The employer sets the days. A result overturned on appeal does not count.
        const recent = await rows<any[]>(admin.from('assessment_attempts').select('id, assessments!inner(skill_id, organization_id, kind)').eq('person_id', personId).eq('assessments.skill_id', test.skill_id).gte('submitted_at', new Date(Date.now() - test.retake_days * 86400000).toISOString()).limit(200));
        const overturned = new Set((await rows<any[]>(admin.from('appeals').select('subject_ref').eq('person_id', personId).eq('subject', 'assessment').eq('status', 'upheld').limit(200))).map((row) => row.subject_ref));
        if (recent.some((row) => !overturned.has(row.id) && row.assessments.organization_id === test.organization_id && ['knowledge', 'language'].includes(row.assessments.kind))) fail(409, 'This person took a test for this skill a short time ago. Wait until the next try is allowed.');
      }
      const { error } = await admin.from('assessment_attempts').insert({ assessment_id: test.id, person_id: personId, job_id: job.id, invited_by: user.id, adjustment_percent: number(body.extra_time, 0, 200) ?? 0 });
      if (error?.code === '23505') fail(409, 'This person already has an open invitation for this test.');
      if (/RETAKE_TOO_SOON/.test(error?.message || '')) fail(409, 'This person took the test a short time ago. Wait until the next try is allowed.');
      if (/RETAKE_LIMIT/.test(error?.message || '')) fail(409, 'This person has used all tries for this test in the last twelve months.');
      if (error) throw error;
      await notify(admin, personId, 'assessment_invite', user.id);
      return { ok: true };
    }
    if (body.action === 'decision') {
      if (!['advance', 'hold', 'offer', 'hired', 'rejected'].includes(body.value)) fail(400, 'Choose a decision.');
      const reason = text(body.reason, 2000);
      if (reason.length < 10) fail(400, 'Write the reason in at least one sentence.');
      if (body.value === 'offer' || body.value === 'hired') {
        const requirements = await jobRequirements(admin, job.id);
        const fit = requirements.length ? (await fitFor(admin, job, requirements, [personId])).get(personId)! : null;
        if (fit && offerBlockers(fit.lines).length) fail(409, 'Some must-have skills are not proven yet. Check them before you make an offer.');
      }
      const stage = await rows<string>(admin.rpc('record_decision', { p_job: job.id, p_person: personId, p_value: body.value, p_reason: reason, p_by: user.id }));
      await notify(admin, personId, 'application_update', user.id);
      await nudge(admin);
      return { stage };
    }
    return fail(400, 'Unknown action.');
  },
});
