import { randomUUID } from 'crypto';
import { itemQuality, languageGap, type Answer } from '@/lib/moat/rules';
import { all, fail, id, isAdmin, number, orgRole, route, rows, skillNames, type Ctx } from '@/lib/platform/server';

const owner = async (ctx: Ctx, org: unknown): Promise<number | null> => (org ? (await orgRole(ctx, org)).orgId : (await isAdmin(ctx)) ? null : fail(403, 'Choose your organization.'));
const owned = (query: any, org: number | null) => (org === null ? query.is('organization_id', null) : query.eq('organization_id', org));

/** Which questions work badly, and how each test is protected. Totals only: nobody's answers are shown. */
export default route({
  GET: async (ctx) => {
    const org = await owner(ctx, ctx.query.org); const { admin } = ctx;
    const [tests, items] = await Promise.all([
      rows<any[]>(owned(admin.from('assessments').select('id, title, kind, lang, supervised, item_ids, draw_count, retake_days, max_attempts, max_shown'), org).eq('status', 'active').in('kind', ['knowledge', 'language']).order('created_at', { ascending: false }).limit(200)),
      all<any>(() => owned(admin.from('assessment_items').select('id, skill_id, level, lang, question, options, answer, shown_count, same_as'), org).is('retired_at', null).order('id'), 2000),
    ]);
    const attempts = tests.length ? await all<any>(() => admin.from('assessment_attempts').select('id, assessment_id, item_ids, answers, result').in('assessment_id', tests.map((test) => test.id)).eq('status', 'scored').order('scored_at', { ascending: false }).order('id'), 10_000) : [];
    const answerOf = new Map<string, number>(items.map((item) => [item.id, item.answer])); const listOf = new Map(tests.map((test) => [test.id, test.item_ids as string[]]));
    const byItem = new Map<string, Answer[]>();
    for (const attempt of attempts) {
      if (attempt.result?.late) continue; // answers that came too late were not saved
      const given = ((attempt.item_ids || listOf.get(attempt.assessment_id) || []) as string[]).filter((item) => answerOf.has(item));
      const right = given.map((item) => attempt.answers?.[item] === answerOf.get(item)); const total = right.filter(Boolean).length;
      if (given.length < 2) continue;
      given.forEach((item, i) => byItem.set(item, [...(byItem.get(item) || []), { choice: attempt.answers?.[item] ?? null, right: right[i], rest: (total - Number(right[i])) / (given.length - 1) }]));
    }
    const maxShown = Math.min(Infinity, ...tests.map((test) => test.max_shown));
    return {
      tests: tests.map(({ item_ids, ...test }) => ({ ...test, pool: item_ids.length })),
      items: items.map((item) => {
        const mine = byItem.get(item.id) || []; const twins = item.same_as ? items.filter((other) => other.same_as === item.same_as && other.id !== item.id) : [];
        const gaps = twins.map((other) => ({ lang: other.lang, ...languageGap(mine, byItem.get(other.id) || []) }));
        return { id: item.id, skill_id: item.skill_id, level: item.level, lang: item.lang, question: item.question, shown: item.shown_count, worn: item.shown_count >= maxShown, same_as: item.same_as, ...itemQuality(mine), languages: gaps };
      }),
      names: await skillNames(admin, items.map((item) => item.skill_id)),
    };
  },
  PATCH: async (ctx) => {
    const org = await owner(ctx, ctx.body.organization_id); const { admin, body } = ctx;
    if (body.test) {
      const test = await rows<any>(owned(admin.from('assessments').select('id, item_ids'), org).eq('id', id(body.test)).eq('status', 'active').maybeSingle()) ?? fail(404, 'Test not found.');
      const draw_count = body.draw_count === null || body.draw_count === '' ? null : number(body.draw_count, 3, 60) ?? fail(400, 'Check the numbers.');
      const retake_days = number(body.retake_days, 0, 365); const max_attempts = number(body.max_attempts, 1, 20); const max_shown = number(body.max_shown, 10, 100000);
      if (retake_days === null || max_attempts === null || max_shown === null) return fail(400, 'Check the numbers.');
      if (draw_count && draw_count > test.item_ids.length) return fail(400, 'The test does not have that many questions.');
      await rows(admin.from('assessments').update({ draw_count: draw_count && Math.round(draw_count), retake_days: Math.round(retake_days), max_attempts: Math.round(max_attempts), max_shown: Math.round(max_shown) }).eq('id', test.id));
      return { ok: true };
    }
    // Two questions are the same one in two languages.
    const pair = await rows<any[]>(owned(admin.from('assessment_items').select('id, skill_id, level, lang, same_as'), org).in('id', [id(body.item), id(body.same_as)]).is('retired_at', null));
    if (pair.length !== 2 || pair[0].lang === pair[1].lang || pair[0].skill_id !== pair[1].skill_id || pair[0].level !== pair[1].level) return fail(400, 'Choose the same question in another language, with the same skill and level.');
    const groups = pair.map((row) => row.same_as).filter(Boolean) as string[]; const group = groups[0] || randomUUID();
    const members = groups.length ? await rows<any[]>(owned(admin.from('assessment_items').select('id, lang'), org).in('same_as', groups).is('retired_at', null)) : [];
    const joined = new Map([...members, ...pair].map((row) => [row.id, row.lang]));
    if (new Set(joined.values()).size !== joined.size) return fail(409, 'This question already has a version in that language.');
    await rows(admin.from('assessment_items').update({ same_as: group }).in('id', [...joined.keys()]));
    return { ok: true };
  },
});
