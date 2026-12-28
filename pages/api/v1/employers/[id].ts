import { fail, number, route, rows, text } from '@/lib/platform/server';

/** What an employer has done, counted from its own jobs and answers. Members who applied can complain. */
export default route({
  GET: async (ctx) => {
    const orgId = number(ctx.query.id, 1, 1e15) ?? fail(404, 'Employer not found.');
    const org = await rows<any>(ctx.admin.from('organizations').select('id, name, customer_status, partner_status').eq('id', orgId).maybeSingle()) ?? fail(404, 'Employer not found.');
    const [facts, jobs, applied] = await Promise.all([
      rows<any>(ctx.admin.rpc('employer_trust', { p_org: orgId })),
      rows<any[]>(ctx.admin.from('jobs').select('id, title, location, employment_type').eq('organization_id', orgId).eq('status', 'open').eq('internal_only', false).order('created_at', { ascending: false }).limit(20)),
      rows<any[]>(ctx.admin.from('job_applications').select('id, jobs!inner(organization_id)').eq('candidate_id', ctx.user.id).eq('jobs.organization_id', orgId).limit(1)),
    ]);
    return { id: org.id, name: org.name, checked: org.customer_status === 'active' || org.partner_status === 'approved', facts, jobs, can_complain: applied.length > 0 };
  },
  POST: async (ctx) => {
    const orgId = number(ctx.query.id, 1, 1e15) ?? fail(404, 'Employer not found.'); const detail = text(ctx.body.detail, 2000);
    if (!['no_reply', 'false_job', 'asked_for_money', 'unfair_treatment', 'other'].includes(ctx.body.kind) || detail.length < 10) fail(400, 'Choose what happened and describe it.');
    const applied = await rows<any[]>(ctx.admin.from('job_applications').select('job_id, jobs!inner(organization_id)').eq('candidate_id', ctx.user.id).eq('jobs.organization_id', orgId).limit(1));
    if (!applied.length) fail(403, 'Only people who applied to this employer can report it here.');
    const { error } = await ctx.admin.from('employer_complaints').insert({ organization_id: orgId, person_id: ctx.user.id, job_id: applied[0].job_id, kind: ctx.body.kind, detail });
    if (error?.code === '23505') fail(409, 'You already reported this employer. We are looking at it.');
    if (error) throw error;
    return { ok: true };
  },
});
