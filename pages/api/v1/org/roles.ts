import { fail, id, number, orgRole, route, rows, skillId, skillNames, text } from '@/lib/platform/server';

/** What each role in the company needs. Shared roles can be copied and changed. */
export default route({
  GET: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.query.org, ['owner', 'recruiter', 'viewer']);
    const roles = await rows<any[]>(ctx.admin.from('role_profiles').select('id, name, name_fr, name_ar, organization_id, family, role_requirements(skill_id, min_level, importance, must_have)').or(`organization_id.is.null,organization_id.eq.${orgId}`).order('name').limit(500));
    return { roles, names: await skillNames(ctx.admin, roles.flatMap((role) => role.role_requirements.map((r: any) => r.skill_id))) };
  },
  PUT: async (ctx) => {
    const { admin, body } = ctx; const { orgId } = await orgRole(ctx, body.organization_id);
    const name = text(body.name, 120);
    if (name.length < 2 || !Array.isArray(body.requirements) || !body.requirements.length || body.requirements.length > 25) return fail(400, 'Give the role a name and between 1 and 25 skills.');
    const needs = new Map<string, any>();
    for (const item of body.requirements) {
      const skill = await skillId(admin, item?.skill_id || item?.name); const min_level = number(item?.min_level, 0.5, 5); const importance = number(item?.importance, 1, 5);
      if (!skill || !min_level || !importance) return fail(400, 'Give every skill a level and an importance.');
      needs.set(skill, { skill_id: skill, min_level, importance: Math.round(importance), must_have: item.must_have === true });
    }
    let roleId: string;
    if (body.id) {
      roleId = (await rows(admin.from('role_profiles').update({ name }).eq('id', id(body.id)).eq('organization_id', orgId).select('id').maybeSingle()))?.id ?? fail(404, 'Role not found.');
    } else roleId = (await rows(admin.from('role_profiles').insert({ organization_id: orgId, name }).select('id').single())).id;
    await rows(admin.from('role_requirements').upsert([...needs.values()].map((need) => ({ role_profile_id: roleId, ...need }))));
    await rows(admin.from('role_requirements').delete().eq('role_profile_id', roleId).not('skill_id', 'in', `(${[...needs.keys()].join(',')})`));
    return { id: roleId };
  },
  DELETE: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.query.org);
    const row = await rows(ctx.admin.from('role_profiles').delete().eq('id', id(ctx.query.id)).eq('organization_id', orgId).select('id').maybeSingle());
    return row ? { ok: true } : fail(404, 'Role not found.');
  },
});
