import { computeStates, day, fail, id, isAdmin, nudge, number, route, rows, skillId, skillNames } from '@/lib/platform/server';

const PLAN = 'id, skill_id, item_id, organization_id, level_before, target_level, level_after, status, due_on, completed_at, check_30, check_90, created_at, organizations(name), learning_items(title, url, provider, hours, method)';
/** The member's learning plans and first 90 days at work. */
export default route({
  GET: async ({ admin, user }) => {
    const [plans, onboarding] = await Promise.all([
      rows<any[]>(admin.from('learning_plans').select(PLAN).eq('person_id', user.id).neq('status', 'cancelled').order('created_at', { ascending: false }).limit(200)),
      rows<any[]>(admin.from('onboarding_plans').select('id, starts_on, tasks, organizations(name)').eq('person_id', user.id).order('created_at', { ascending: false }).limit(5)),
    ]);
    const skills = [...plans.map((plan) => plan.skill_id), ...onboarding.flatMap((plan) => plan.tasks.map((task: any) => task.skill_id).filter(Boolean))];
    return { plans, onboarding, names: await skillNames(admin, skills) };
  },
  POST: async ({ admin, user, body }) => {
    let item: any = null;
    if (body.item_id) {
      item = await rows(admin.from('learning_items').select('id, skill_id, level_to, organization_id').eq('id', id(body.item_id)).maybeSingle());
      if (!item || item.organization_id) fail(404, 'Course not found.');
    }
    const skill = item?.skill_id ?? await skillId(admin, body.skill) ?? fail(400, 'Choose a skill.');
    const target = number(item?.level_to ?? body.target, 0.5, 5) ?? fail(400, 'Choose a level from 0 to 5.');
    const before = (await computeStates(admin, [user.id], false)).get(user.id)!.get(skill)?.level ?? null;
    const { error } = await admin.from('learning_plans').insert({ person_id: user.id, skill_id: skill, item_id: item?.id ?? null, level_before: before, target_level: target, due_on: day(body.due_on), created_by: user.id });
    if (error?.code === '23505') fail(409, 'You already have a plan for this skill.');
    if (error) throw error;
    return { ok: true };
  },
  PATCH: async (ctx) => {
    const { admin, user, body } = ctx;
    if (body.onboarding_id) {
      const plan = await rows<any>(admin.from('onboarding_plans').select('id, person_id, tasks').eq('id', id(body.onboarding_id)).maybeSingle());
      if (!plan || (plan.person_id !== user.id && !(await isAdmin(ctx)))) return fail(404, 'Not found.');
      await rows(admin.from('onboarding_plans').update({ tasks: plan.tasks.map((task: any) => (task.id === body.task_id ? { ...task, done: body.done === true } : task)) }).eq('id', plan.id));
      return { ok: true };
    }
    // "Proven" is missing on purpose: only new proof can set it.
    if (!['planned', 'started', 'completed', 'cancelled'].includes(body.status)) fail(400, 'Unknown answer.');
    const row = await rows(admin.from('learning_plans').update({ status: body.status, ...(body.status === 'completed' ? { completed_at: new Date().toISOString() } : {}) })
      .eq('id', id(body.id)).eq('person_id', user.id).in('status', ['planned', 'started', 'completed']).select('id').maybeSingle());
    if (!row) fail(404, 'Not found.');
    await nudge(admin);
    return { ok: true };
  },
});
