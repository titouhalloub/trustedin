import { teamGaps, trainingMethod, trainingReturn, type Need } from '@/lib/platform/engine';
import { agreedEmployees, computeStates, day, fail, id, number, orgRole, route, rows, skillId, skillNames, text, type Ctx } from '@/lib/platform/server';

const cycleOf = async (ctx: Ctx, orgId: number, cycle: unknown) => (await rows<any>(ctx.admin.from('tna_cycles').select('*').eq('id', id(cycle)).eq('organization_id', orgId).maybeSingle())) ?? fail(404, 'Training review not found.');
const optional = (value: unknown, high = 1e12) => (value === undefined ? undefined : number(value, 0, high));

/** Goal, need, gap, cause, priority, plan, learning, proof: one training review from start to end. */
export default route({
  GET: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.query.org);
    if (!ctx.query.cycle) {
      const [cycles, people] = await Promise.all([rows(ctx.admin.from('tna_cycles').select('*').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(100)), agreedEmployees(ctx, orgId)]);
      return { cycles, teams: [...new Set(people.map((p) => p.team).filter(Boolean))], ready: people.filter((p) => p.agreed && p.role_profile_id).length, employees: people.filter((p) => p.relation === 'employee').length };
    }
    const cycle = await cycleOf(ctx, orgId, ctx.query.cycle);
    const [allGaps, allPlans, people] = await Promise.all([
      rows<any[]>(ctx.admin.from('tna_gaps').select('*').eq('cycle_id', cycle.id).order('priority', { ascending: false })),
      rows<any[]>(ctx.admin.from('learning_plans').select('id, person_id, skill_id, item_id, target_level, level_before, level_after, status, due_on, completed_at, check_30, check_90, learning_items(title)').eq('cycle_id', cycle.id).order('created_at')),
      agreedEmployees(ctx, orgId),
    ]);
    // Someone who took their agreement back, or left, is no longer named here.
    const agreed = new Set(people.filter((p) => p.agreed).map((p) => p.id));
    const plans = allPlans.filter((plan) => agreed.has(plan.person_id)); const gaps = allGaps.map((gap) => ({ ...gap, person_ids: gap.person_ids.filter((person: string) => agreed.has(person)) }));
    const items = gaps.length ? await rows<any[]>(ctx.admin.from('learning_items').select('id, title, skill_id, method, hours, cost, currency, level_from, level_to, organization_id').in('skill_id', gaps.map((gap) => gap.skill_id)).or(`organization_id.is.null,organization_id.eq.${orgId}`).order('cost').limit(500)) : [];
    const proven = plans.filter((plan) => plan.level_after !== null && plan.level_before !== null);
    return {
      cycle, gaps: gaps.map((gap) => ({ ...gap, suggested: trainingMethod(Number(gap.avg_gap), gap.cause) })), plans, items, people: people.filter((p) => agreed.has(p.id)).map(({ id: person, name, team }) => ({ id: person, name, team })),
      result: { return: cycle.benefit !== null && cycle.cost !== null ? trainingReturn(Number(cycle.benefit), Number(cycle.cost)) : null, proven: plans.filter((plan) => plan.status === 'proven').length, plans: plans.length, average_rise: proven.length ? Math.round((proven.reduce((sum, plan) => sum + Number(plan.level_after) - Number(plan.level_before), 0) / proven.length) * 100) / 100 : null },
      names: await skillNames(ctx.admin, [...gaps, ...plans].map((row) => row.skill_id)),
    };
  },
  POST: async (ctx) => {
    const { admin, user, body } = ctx; const { orgId } = await orgRole(ctx, body.organization_id);
    if (body.action === 'item') {
      const skill = await skillId(admin, body.skill) ?? fail(400, 'Choose a skill.'); const from = number(body.level_from, 0, 5) ?? 0; const to = number(body.level_to, 0, 5);
      const title = text(body.title, 200); const url = text(body.url, 500);
      if (title.length < 3 || !to || to <= from) return fail(400, 'Give the course a name, a start level and a higher end level.');
      if (url && !/^https:\/\//i.test(url)) fail(400, 'Use a full web address that starts with https://.');
      await rows(admin.from('learning_items').insert({ organization_id: orgId, title, provider: text(body.provider, 120) || null, url: url || null, skill_id: skill, level_from: from, level_to: to, hours: number(body.hours, 0.1, 2000) ?? 1, cost: number(body.cost, 0, 1e9) ?? 0, currency: text(body.currency, 3).toUpperCase() || null, method: ['practice', 'coaching', 'course', 'programme', 'reading'].includes(body.method) ? body.method : 'course', lang: ['en', 'fr', 'ar'].includes(body.lang) ? body.lang : 'en', created_by: user.id }));
      return { ok: true };
    }
    if (body.action === 'cycle') {
      const name = text(body.name, 120); const goal = text(body.goal, 500);
      if (name.length < 3 || goal.length < 5) fail(400, 'Give the review a name and the business goal behind it.');
      const team = text(body.team, 80) || null;
      const people = (await agreedEmployees(ctx, orgId)).filter((p) => p.agreed && p.role_profile_id && (!team || p.team === team));
      if (!people.length) fail(400, 'Nobody is ready yet. People need a role, and they need to agree to share their skills.');
      const needsByRole = await rows<any[]>(admin.from('role_requirements').select('role_profile_id, skill_id, min_level, importance').in('role_profile_id', [...new Set(people.map((p) => p.role_profile_id!))]).limit(1000));
      const needs: Need[] = people.flatMap((p) => needsByRole.filter((need) => need.role_profile_id === p.role_profile_id).map((need) => ({ person_id: p.id, skill_id: need.skill_id, min_level: Number(need.min_level), importance: need.importance })));
      const gaps = teamGaps(needs, await computeStates(admin, people.map((p) => p.id), false));
      const cycle = await rows(admin.from('tna_cycles').insert({ organization_id: orgId, name, goal, team, measure: text(body.measure, 200) || null, measure_before: number(body.measure_before, -1e12, 1e12), budget: number(body.budget, 0, 1e12), currency: text(body.currency, 3).toUpperCase() || null, created_by: user.id }).select('id').single());
      if (gaps.length) await rows(admin.from('tna_gaps').insert(gaps.map((gap) => ({ cycle_id: cycle.id, ...gap }))));
      return { id: cycle.id };
    }
    if (body.action === 'plan') {
      const cycle = await cycleOf(ctx, orgId, body.cycle_id); const skill = id(body.skill_id);
      const gap = await rows<any>(admin.from('tna_gaps').select('cause, person_ids').eq('cycle_id', cycle.id).eq('skill_id', skill).maybeSingle()) ?? fail(404, 'Not found.');
      if (gap.cause === 'unchecked') fail(409, 'Check the cause first. Training only helps when the skill itself is missing.');
      if (gap.cause !== 'skill') fail(409, 'The cause is not a missing skill, so training will not fix it. Change the work instead.');
      const agreed = (await agreedEmployees(ctx, orgId)).filter((p) => p.agreed && p.role_profile_id && gap.person_ids.includes(p.id));
      const item = body.item_id ? await rows<any>(admin.from('learning_items').select('id, organization_id, level_to').eq('id', id(body.item_id)).eq('skill_id', skill).maybeSingle()) : null;
      if (body.item_id && (!item || (item.organization_id && Number(item.organization_id) !== orgId))) fail(404, 'Course not found.');
      const [states, needs] = await Promise.all([computeStates(admin, agreed.map((p) => p.id), false), rows<any[]>(admin.from('role_requirements').select('role_profile_id, min_level').eq('skill_id', skill))]);
      let made = 0;
      for (const person of agreed) {
        const target = Number(needs.find((need) => need.role_profile_id === person.role_profile_id)?.min_level ?? item?.level_to ?? 3);
        const { error } = await admin.from('learning_plans').insert({ person_id: person.id, organization_id: orgId, cycle_id: cycle.id, skill_id: skill, item_id: item?.id ?? null, level_before: states.get(person.id)?.get(skill)?.level ?? null, target_level: target, due_on: day(body.due_on), created_by: user.id });
        if (!error) made += 1; else if (error.code !== '23505') throw error;
      }
      return { made };
    }
    return fail(400, 'Unknown action.');
  },
  PATCH: async (ctx) => {
    const { admin, body } = ctx; const { orgId } = await orgRole(ctx, body.organization_id);
    if (body.plan_id) {
      const change: any = {};
      for (const key of ['check_30', 'check_90']) if (body[key] !== undefined) change[key] = Math.round(number(body[key], 1, 5) ?? fail(400, 'Choose a score from 1 to 5.'));
      const row = await rows(admin.from('learning_plans').update(change).eq('id', id(body.plan_id)).eq('organization_id', orgId).select('id').maybeSingle());
      return row ? { ok: true } : fail(404, 'Not found.');
    }
    const cycle = await cycleOf(ctx, orgId, body.cycle_id);
    if (body.gap_id) {
      const change: any = { updated_at: new Date().toISOString() };
      if (['unchecked', 'skill', 'tools', 'process', 'motivation', 'workload'].includes(body.cause)) change.cause = body.cause;
      if ([1, 1.5, 2].includes(Number(body.urgency))) change.urgency = Number(body.urgency);
      if (['practice', 'coaching', 'course', 'programme', 'move', 'hire', 'fix_work'].includes(body.method)) change.method = body.method;
      if (body.note !== undefined) change.note = text(body.note, 1000) || null;
      await rows(admin.from('tna_gaps').update(change).eq('id', id(body.gap_id)).eq('cycle_id', cycle.id));
      return { ok: true };
    }
    const change: any = { measure_after: body.measure_after === undefined ? undefined : number(body.measure_after, -1e12, 1e12), cost: optional(body.cost), benefit: optional(body.benefit) };
    if (body.status === 'closed') Object.assign(change, { status: 'closed', closed_at: new Date().toISOString() });
    await rows(admin.from('tna_cycles').update(JSON.parse(JSON.stringify(change))).eq('id', cycle.id));
    return { ok: true };
  },
});
