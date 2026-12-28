import { impactRatios } from '@/lib/platform/engine';
import { nudge, orgRole, route, rows, settleAppeal } from '@/lib/platform/server';

/** Compares how often each group moves forward. Totals only: nobody's own answer is ever shown. */
export default route({
  GET: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.query.org);
    const jobs = await rows<any[]>(ctx.admin.from('jobs').select('id').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(1000));
    const counts = jobs.length ? await rows<any[]>(ctx.admin.rpc('fairness_counts', { p_job_ids: jobs.map((job) => job.id) })) : [];
    const groups: Record<string, ReturnType<typeof impactRatios>> = {};
    for (const dimension of ['gender', 'age', 'disability']) groups[dimension] = impactRatios(counts.filter((row) => row.dimension === dimension).map((row) => ({ group: row.grp, applied: Number(row.applied), advanced: Number(row.advanced) })))
      // A small group could point to one person, so its numbers never leave the server.
      .map((g) => (g.state === 'not_enough' ? { ...g, applied: null as any, advanced: null as any } : g));
    const appeals = await rows<any[]>(ctx.admin.from('appeals').select('id, subject, message, status, due_on, answer, original_decider, created_at').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(200));
    return { groups, jobs: jobs.length, appeals: appeals.map(({ original_decider, ...row }) => ({ ...row, yours: original_decider === ctx.user.id })) };
  },
  /** Another person in the company answers the appeal. The first decider cannot. */
  PATCH: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.body.organization_id);
    await settleAppeal(ctx, ctx.body.id, ctx.body.status, ctx.body.answer, orgId);
    await nudge(ctx.admin);
    return { ok: true };
  },
});
