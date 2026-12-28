import { isLanguage } from '@/lib/platform/languages';
import { all, fail, id, isAdmin, list, nudge, number, orgRole, route, rows, skillId, skillNames, text, type Ctx } from '@/lib/platform/server';

const KINDS = ['knowledge', 'language', 'work_sample', 'portfolio'];
/** Tests belong to an organization, or to Trustedin when an admin makes them. */
async function owner(ctx: Ctx, organization: unknown): Promise<number | null> {
  if (organization) return (await orgRole(ctx, organization)).orgId;
  return (await isAdmin(ctx)) ? null : fail(403, 'Choose your organization.');
}
const owned = (query: any, org: number | null) => (org === null ? query.is('organization_id', null) : query.eq('organization_id', org));

export default route({
  GET: async (ctx) => {
    // "mine": tests the signed-in member was invited to.
    if (ctx.query.mine) {
      const attempts = await rows<any[]>(ctx.admin.from('assessment_attempts').select('id, status, level, due_at, submitted_at, assessments(title, kind, minutes, lang, skill_id, organizations(name)), jobs(title)').eq('person_id', ctx.user.id).order('created_at', { ascending: false }).limit(100));
      return { attempts, names: await skillNames(ctx.admin, attempts.map((a) => a.assessments.skill_id)) };
    }
    const org = await owner(ctx, ctx.query.org);
    const [tests, items] = await Promise.all([
      rows<any[]>(owned(ctx.admin.from('assessments').select('id, title, kind, skill_id, lang, minutes, status, supervised, max_level, item_ids, rubric, created_at'), org).neq('status', 'retired').order('created_at', { ascending: false }).limit(200)),
      all<any>(() => owned(ctx.admin.from('assessment_items').select('id, skill_id, level, lang, question, options, answer, author_id, reviewer_id'), org).is('retired_at', null).order('created_at', { ascending: false }).order('id'), 2000),
    ]);
    let review = ctx.admin.from('assessment_attempts').select('id, submitted_at, answers, person_id, profiles!assessment_attempts_person_id_fkey(full_name), assessments!inner(id, title, rubric, instructions, organization_id)').eq('status', 'submitted');
    review = org === null ? review.is('assessments.organization_id', null) : review.eq('assessments.organization_id', org);
    const toReview = await rows<any[]>(review.order('submitted_at').limit(200));
    return { tests, items: items.map((item) => ({ ...item, mine: item.author_id === ctx.user.id })), to_review: toReview.filter((a) => a.person_id !== ctx.user.id), names: await skillNames(ctx.admin, [...tests, ...items].map((row) => row.skill_id)) };
  },
  POST: async (ctx) => {
    const { admin, user, body } = ctx; const org = await owner(ctx, body.organization_id);
    const skill = await skillId(admin, body.skill) ?? fail(400, 'Choose a skill.');
    const lang = isLanguage(body.lang) ? body.lang : 'en';
    if (body.type === 'item') {
      const question = text(body.question, 2000); const options = Array.isArray(body.options) ? body.options.map((o: unknown) => text(o, 300)).filter(Boolean) : [];
      const answer = number(body.answer, 0, options.length - 1); const level = number(body.level, 1, 5);
      if (question.length < 5 || options.length < 2 || options.length > 6 || answer === null || !level) return fail(400, 'Write a question, two to six answers, the right answer and a level.');
      await rows(admin.from('assessment_items').insert({ organization_id: org, skill_id: skill, level: Math.round(level), lang, question, options, answer, author_id: user.id }));
      return { ok: true };
    }
    const title = text(body.title, 160);
    if (title.length < 3 || !KINDS.includes(body.kind)) return fail(400, 'Give the test a name and a type.');
    const choice = body.kind === 'knowledge' || body.kind === 'language';
    let item_ids: string[] = []; let max_level = 5;
    if (choice) {
      // Only questions a second person has checked are used.
      const items = await rows<any[]>(owned(admin.from('assessment_items').select('id, level'), org).eq('skill_id', skill).eq('lang', lang).is('retired_at', null).not('reviewer_id', 'is', null).order('level').limit(60));
      if (items.length < 3) fail(400, 'At least three checked questions are needed for this skill and language.');
      item_ids = items.map((item) => item.id); max_level = Math.max(...items.map((item) => item.level));
    }
    const rubric = list(body.rubric, 10, 200).map((name, i) => ({ id: `r${i}`, name }));
    if (!choice && (!rubric.length || text(body.instructions, 5000).length < 20)) fail(400, 'Describe the task and write at least one thing you will look at.');
    const test = await rows(admin.from('assessments').insert({ organization_id: org, title, kind: body.kind, skill_id: skill, lang, instructions: text(body.instructions, 5000) || null, item_ids, rubric, max_level, minutes: number(body.minutes, 1, 480), supervised: body.supervised === true, created_by: user.id }).select('id').single());
    return { id: test.id };
  },
  PATCH: async (ctx) => {
    const { admin, user, body } = ctx; const org = await owner(ctx, body.organization_id);
    if (body.item_id) {
      const item = await rows<any>(owned(admin.from('assessment_items').select('id, author_id'), org).eq('id', id(body.item_id)).maybeSingle());
      if (!item) return fail(404, 'Question not found.');
      if (body.retire) await rows(admin.from('assessment_items').update({ retired_at: new Date().toISOString() }).eq('id', item.id));
      else if (item.author_id === user.id) return fail(403, 'Someone else has to check a question you wrote.');
      else await rows(admin.from('assessment_items').update({ reviewer_id: user.id }).eq('id', item.id));
    } else await rows(owned(admin.from('assessments').update({ status: 'retired' }), org).eq('id', id(body.id)));
    await nudge(admin);
    return { ok: true };
  },
});
