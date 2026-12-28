import { testLevel } from '@/lib/platform/engine';
import { addEvidence, fail, id, issuerStrength, nudge, number, orgRole, isAdmin, notify, route, rows, text, type Ctx } from '@/lib/platform/server';

const GRACE_MS = 60_000;
const read = (ctx: Ctx, attempt: unknown) => rows<any>(ctx.admin.from('assessment_attempts').select('*, assessments(*)').eq('id', id(attempt, 'Test not found.')).maybeSingle());
const isChoice = (kind: string) => kind === 'knowledge' || kind === 'language';

/** Taking a test. The right answers stay on the server. */
export default route({
  GET: async (ctx) => {
    const attempt = await read(ctx, ctx.query.id);
    if (!attempt || attempt.person_id !== ctx.user.id) return fail(404, 'Test not found.');
    const test = attempt.assessments;
    const started = attempt.status !== 'invited';
    let questions: any[] = [];
    if (isChoice(test.kind) && attempt.status === 'started') {
      const items = await rows<any[]>(ctx.admin.from('assessment_items').select('id, question, options').in('id', test.item_ids));
      questions = test.item_ids.map((item: string) => items.find((row) => row.id === item)).filter(Boolean);
    }
    return { id: attempt.id, status: attempt.status, due_at: attempt.due_at, level: attempt.level, result: attempt.result, answers: attempt.answers, title: test.title, kind: test.kind, lang: test.lang, minutes: test.minutes && Math.round(test.minutes * (1 + attempt.adjustment_percent / 100)), count: test.item_ids.length, instructions: started || !isChoice(test.kind) ? test.instructions : null, rubric: test.rubric, questions };
  },
  POST: async (ctx) => {
    const { admin, user, body } = ctx; const attempt = await read(ctx, body.id);
    if (!attempt || attempt.person_id !== user.id) return fail(404, 'Test not found.');
    const test = attempt.assessments; const now = new Date();
    // Someone who wrote or checked the questions knows the answers.
    const helped = isChoice(test.kind) ? await rows<any[]>(admin.from('assessment_items').select('id').in('id', test.item_ids).or(`author_id.eq.${user.id},reviewer_id.eq.${user.id}`).limit(1)) : [];
    if (test.created_by === user.id || helped.length) fail(403, 'You helped to make this test, so you cannot take it.');
    if (body.action === 'start') {
      if (attempt.status !== 'invited') return { ok: true };
      const minutes = test.minutes && test.minutes * (1 + attempt.adjustment_percent / 100);
      await rows(admin.from('assessment_attempts').update({ status: 'started', started_at: now.toISOString(), due_at: minutes ? new Date(now.getTime() + minutes * 60000).toISOString() : null }).eq('id', attempt.id).eq('status', 'invited'));
      return { ok: true };
    }
    if (attempt.status !== 'started') fail(409, 'This test is already finished.');
    const late = attempt.due_at && now.getTime() > Date.parse(attempt.due_at) + GRACE_MS;
    if (!isChoice(test.kind)) {
      if (late) { await rows(admin.from('assessment_attempts').update({ status: 'expired' }).eq('id', attempt.id)); fail(409, 'The time for this test is over.'); }
      const work = text(body.work, 20000);
      if (work.length < 20) fail(400, 'Write your answer or add a link to your work.');
      await rows(admin.from('assessment_attempts').update({ status: 'submitted', submitted_at: now.toISOString(), answers: { work } }).eq('id', attempt.id).eq('status', 'started'));
      return { ok: true };
    }
    // Late answers are not counted, but the test still ends with an honest result.
    const answers: Record<string, number> = {};
    if (!late) for (const item of test.item_ids) { const value = number(body.answers?.[item], 0, 10); if (value !== null) answers[item] = value; }
    const items = await rows<any[]>(admin.from('assessment_items').select('id, level, answer').in('id', test.item_ids));
    const result = testLevel(items, answers, test.max_level);
    const saved = await rows(admin.from('assessment_attempts').update({ status: 'scored', submitted_at: now.toISOString(), scored_at: now.toISOString(), answers, result: { ...result, late: !!late }, level: result.level }).eq('id', attempt.id).eq('status', 'started').select('id').maybeSingle());
    if (saved && !late) await addEvidence(admin, { person_id: user.id, skill_id: test.skill_id, level: result.level, source: 'assessment', strength: await issuerStrength(admin, 'assessment', test.organization_id, test.supervised), issuer_org_id: test.organization_id, issuer_id: test.created_by, proof_ref: attempt.id, origin: `attempt:${attempt.id}`, months: 24 });
    await nudge(admin);
    return { ok: true };
  },
  /** Judging a work sample against the points written down before the test. */
  PATCH: async (ctx) => {
    const { admin, user, body } = ctx; const attempt = await read(ctx, body.id);
    if (!attempt) return fail(404, 'Test not found.');
    const test = attempt.assessments;
    if (test.organization_id) await orgRole(ctx, test.organization_id); else if (!(await isAdmin(ctx))) fail(403, 'You do not have access to this organization.');
    if (attempt.person_id === user.id) fail(403, 'You cannot judge your own work.');
    if (attempt.status !== 'submitted') fail(409, 'This test is already finished.');
    const scores = test.rubric.map((point: any) => ({ ...point, score: number(body.scores?.[point.id], 0, 5) }));
    if (scores.some((point: any) => point.score === null)) fail(400, 'Score every point from 0 to 5.');
    const feedback = text(body.feedback, 2000);
    if (feedback.length < 10) fail(400, 'Write a short comment for the person.');
    const level = Math.round((scores.reduce((sum: number, point: any) => sum + point.score, 0) / scores.length) * 10) / 10;
    const saved = await rows(admin.from('assessment_attempts').update({ status: 'scored', scored_at: new Date().toISOString(), scored_by: user.id, level, result: { points: scores, feedback } }).eq('id', attempt.id).eq('status', 'submitted').select('id').maybeSingle());
    if (saved) await addEvidence(admin, { person_id: attempt.person_id, skill_id: test.skill_id, level, source: test.kind, strength: await issuerStrength(admin, test.kind, test.organization_id), issuer_org_id: test.organization_id, issuer_id: user.id, proof_ref: attempt.id, origin: `attempt:${attempt.id}`, months: 36 });
    await notify(admin, attempt.person_id, 'assessment_scored', user.id);
    await nudge(admin);
    return { ok: true };
  },
});
