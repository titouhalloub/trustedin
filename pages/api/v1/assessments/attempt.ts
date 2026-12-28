import { drawItems, resultStrength } from '@/lib/moat/rules';
import { testLevel } from '@/lib/platform/engine';
import { addEvidence, computeStates, fail, id, issuerStrength, nudge, number, orgRole, isAdmin, notify, route, rows, seesAnswers, text, type Ctx } from '@/lib/platform/server';

const GRACE_MS = 60_000;
const read = (ctx: Ctx, attempt: unknown) => rows<any>(ctx.admin.from('assessment_attempts').select('*, assessments(*)').eq('id', id(attempt, 'Test not found.')).maybeSingle());
/** The questions this person was given. Tests started before questions were drawn use the whole list. */
const given = (attempt: any): string[] => attempt.item_ids || attempt.assessments.item_ids;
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
      const items = await rows<any[]>(ctx.admin.from('assessment_items').select('id, question, options').in('id', given(attempt)));
      questions = given(attempt).map((item: string) => items.find((row) => row.id === item)).filter(Boolean);
    }
    return { id: attempt.id, status: attempt.status, due_at: attempt.due_at, level: attempt.level, result: isChoice(test.kind) ? attempt.result && { late: attempt.result.late } : attempt.result, answers: attempt.answers, title: test.title, kind: test.kind, lang: test.lang, minutes: test.minutes && Math.round(test.minutes * (1 + attempt.adjustment_percent / 100)), count: attempt.item_ids?.length ?? Math.min(test.draw_count || Infinity, test.item_ids.length), instructions: started || !isChoice(test.kind) ? test.instructions : null, rubric: test.rubric, questions };
  },
  POST: async (ctx) => {
    const { admin, user, body } = ctx; const attempt = await read(ctx, body.id);
    if (!attempt || attempt.person_id !== user.id) return fail(404, 'Test not found.');
    const test = attempt.assessments; const now = new Date();
    // Someone who wrote or checked the questions knows the answers.
    const helped = isChoice(test.kind) ? await rows<any[]>(admin.from('assessment_items').select('id').in('id', test.item_ids).or(`author_id.eq.${user.id},reviewer_id.eq.${user.id}`).limit(1)) : [];
    if (test.created_by === user.id || helped.length) fail(403, 'You helped to make this test, so you cannot take it.');
    if (isChoice(test.kind) && await seesAnswers(admin, user.id, test.organization_id)) fail(403, 'You can open the answers of this test, so you cannot take it.');
    if (body.action === 'start') {
      if (attempt.status !== 'invited') return { ok: true };
      const minutes = test.minutes && test.minutes * (1 + attempt.adjustment_percent / 100);
      let items: string[] = [];
      if (isChoice(test.kind)) {
        const [pool, before] = await Promise.all([
          rows<any[]>(admin.from('assessment_items').select('id, level, shown_count').in('id', test.item_ids).is('retired_at', null)),
          rows<any[]>(admin.from('assessment_attempts').select('item_ids').eq('assessment_id', test.id).eq('person_id', user.id).not('item_ids', 'is', null).limit(50)),
        ]);
        if (pool.length < 3) fail(409, 'This test has too few questions left. Please tell the employer.');
        items = drawItems(pool.map((item) => ({ id: item.id, level: item.level, shown: item.shown_count })), test.draw_count, { seen: new Set(before.flatMap((row) => row.item_ids)), maxShown: test.max_shown });
      }
      await rows(admin.rpc('start_attempt', { p_id: attempt.id, p_items: items, p_due: minutes ? new Date(now.getTime() + minutes * 60000).toISOString() : null }));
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
    if (!late) for (const item of given(attempt)) { const value = number(body.answers?.[item], 0, 10); if (value !== null) answers[item] = value; }
    const items = await rows<any[]>(admin.from('assessment_items').select('id, level, answer').in('id', given(attempt)));
    const result = testLevel(items, answers, test.max_level);
    const saved = await rows(admin.from('assessment_attempts').update({ status: 'scored', submitted_at: now.toISOString(), scored_at: now.toISOString(), answers, result: { ...result, late: !!late }, level: result.level }).eq('id', attempt.id).eq('status', 'started').select('id').maybeSingle());
    if (saved && !late) {
      // The newest result replaces older ones, so taking a test again never counts twice.
      const before = (await rows<any[]>(admin.from('assessment_attempts').select('id').eq('assessment_id', test.id).eq('person_id', user.id).neq('id', attempt.id).limit(200))).flatMap((row) => [`attempt:${row.id}`, `attempt:${row.id}:watched`]);
      if (before.length) await rows(admin.from('evidence').update({ status: 'replaced' }).in('origin', before).eq('status', 'active'));
    }
    if (saved && !late) await addEvidence(admin, { person_id: user.id, skill_id: test.skill_id, level: result.level, source: 'assessment', strength: Math.min(await issuerStrength(admin, 'assessment', test.organization_id, false), resultStrength(test.kind, false, given(attempt).length, test.item_ids.length)), issuer_org_id: test.organization_id, issuer_id: test.created_by, proof_ref: attempt.id, origin: `attempt:${attempt.id}`, months: 24 });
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
    if (body.watched === true) {
      if (!test.supervised || attempt.status !== 'scored' || attempt.supervised_by) fail(409, 'This cannot be confirmed for this test.');
      const old = await rows<any>(admin.from('evidence').select('id, level, observed_at').eq('origin', `attempt:${attempt.id}`).eq('status', 'active').maybeSingle()) ?? fail(409, 'This cannot be confirmed for this test.');
      const claimed = await rows(admin.from('assessment_attempts').update({ supervised_by: user.id }).eq('id', attempt.id).is('supervised_by', null).select('id').maybeSingle());
      if (!claimed) return { ok: true };
      await addEvidence(admin, { person_id: attempt.person_id, skill_id: test.skill_id, level: Number(old.level), source: 'assessment', strength: Math.min(await issuerStrength(admin, 'assessment', test.organization_id), resultStrength(test.kind, true, given(attempt).length, test.item_ids.length)), issuer_org_id: test.organization_id, issuer_id: user.id, proof_ref: attempt.id, origin: `attempt:${attempt.id}:watched`, months: 24 });
      await rows(admin.from('evidence').update({ status: 'replaced' }).eq('id', old.id));
      await computeStates(admin, [attempt.person_id]);
      await nudge(admin);
      return { ok: true };
    }
    if (attempt.status !== 'submitted') fail(409, 'This test is already finished.');
    const scores = test.rubric.map((point: any) => ({ ...point, score: number(body.scores?.[point.id], 0, 5) }));
    if (scores.some((point: any) => point.score === null)) fail(400, 'Score every point from 0 to 5.');
    const feedback = text(body.feedback, 2000);
    if (feedback.length < 10) fail(400, 'Write a short comment for the person.');
    const level = Math.round((scores.reduce((sum: number, point: any) => sum + point.score, 0) / scores.length) * 10) / 10;
    const saved = await rows(admin.from('assessment_attempts').update({ status: 'scored', scored_at: new Date().toISOString(), scored_by: user.id, level, result: { points: scores, feedback } }).eq('id', attempt.id).eq('status', 'submitted').select('id').maybeSingle());
    if (saved) await addEvidence(admin, { person_id: attempt.person_id, skill_id: test.skill_id, level, source: test.kind, strength: Math.min(await issuerStrength(admin, test.kind, test.organization_id), resultStrength(test.kind, test.supervised, 0, 0)), issuer_org_id: test.organization_id, issuer_id: user.id, proof_ref: attempt.id, origin: `attempt:${attempt.id}`, months: 36 });
    await notify(admin, attempt.person_id, 'assessment_scored', user.id);
    await nudge(admin);
    return { ok: true };
  },
});
