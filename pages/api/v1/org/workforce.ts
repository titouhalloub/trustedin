import { staffingGap } from '@/lib/platform/engine';
import { agreedEmployees, day, fail, id, number, orgRole, route, rows, text } from '@/lib/platform/server';

const whole = (value: unknown) => Math.round(number(value ?? 0, 0, 100000) ?? 0);
/** How many people each role needs, and whether to train, move, hire or contract. Also the company's own pay ranges. */
export default route({
  GET: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.query.org);
    const [plans, roles, people, pay, market] = await Promise.all([
      rows<any[]>(ctx.admin.from('workforce_plans').select('*').eq('organization_id', orgId).order('needed_by').limit(200)),
      rows<any[]>(ctx.admin.from('role_profiles').select('id, name, name_fr, name_ar').or(`organization_id.is.null,organization_id.eq.${orgId}`).order('name').limit(500)),
      agreedEmployees(ctx, orgId),
      rows<any[]>(ctx.admin.from('pay_reports').select('*').eq('organization_id', orgId).order('updated_at', { ascending: false }).limit(200)),
      rows<any[]>(ctx.admin.rpc('pay_ranges', {})),
    ]);
    const count = (role: string) => people.filter((p) => p.relation === 'employee' && p.role_profile_id === role).length;
    // A company sees the market range only for roles where it shares its own pay.
    const shared = new Set(pay.map((row) => row.role_profile_id));
    return { roles, pay, market: market.filter((row) => shared.has(row.role_profile_id)), plans: plans.map((plan) => ({ ...plan, current: count(plan.role_profile_id), ...staffingGap(plan, count(plan.role_profile_id)) })) };
  },
  PUT: async (ctx) => {
    const { admin, body } = ctx; const { orgId } = await orgRole(ctx, body.organization_id);
    const role = await rows(admin.from('role_profiles').select('id, organization_id').eq('id', id(body.role_profile_id, 'Role not found.')).maybeSingle());
    if (!role || (role.organization_id && Number(role.organization_id) !== orgId)) fail(404, 'Role not found.');
    if (body.type === 'pay') {
      if (role.organization_id) fail(400, 'Choose a shared role, so pay can be compared.');
      const low = number(body.pay_min, 0.01, 1e10); const high = number(body.pay_max, 0.01, 1e10); const country = text(body.country, 2).toUpperCase(); const currency = text(body.currency, 3).toUpperCase();
      if (!low || !high || high < low || !/^[A-Z]{2}$/.test(country) || !/^[A-Z]{3}$/.test(currency) || !['junior', 'mid-level', 'senior', 'lead', 'director'].includes(body.seniority) || !['hourly', 'monthly', 'annual'].includes(body.period)) return fail(400, 'Fill in the country, level, currency and both amounts.');
      await rows(admin.from('pay_reports').upsert({ organization_id: orgId, role_profile_id: role.id, country, currency, seniority: body.seniority, period: body.period, pay_min: low, pay_max: high, updated_at: new Date().toISOString() }, { onConflict: 'organization_id,role_profile_id,country,seniority,currency,period' }));
      return { ok: true };
    }
    const needed_by = day(body.needed_by) ?? fail(400, 'Choose a date.');
    await rows(admin.from('workforce_plans').upsert({ organization_id: orgId, role_profile_id: role.id, needed_by, needed: whole(body.needed), expected_leavers: whole(body.expected_leavers), train: whole(body.train), move: whole(body.move), hire: whole(body.hire), contract: whole(body.contract), note: text(body.note, 1000) || null, updated_at: new Date().toISOString() }, { onConflict: 'organization_id,role_profile_id,needed_by' }));
    return { ok: true };
  },
  DELETE: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.query.org);
    await rows(ctx.admin.from(ctx.query.type === 'pay' ? 'pay_reports' : 'workforce_plans').delete().eq('id', id(ctx.query.id)).eq('organization_id', orgId));
    return { ok: true };
  },
});
