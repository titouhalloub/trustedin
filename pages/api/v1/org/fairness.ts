import { safeRatios, type GroupCount } from '@/lib/platform/engine';
import { nudge, orgRole, route, rows, settleAppeal, type Ctx } from '@/lib/platform/server';

type Count = GroupCount & { dimension: string };
const MONTH = 30 * 86400000;
/** One picture a month. Live totals would show how one person answered as soon as that person moved. */
async function monthly(ctx: Ctx, orgId: number, jobs: number[]): Promise<{ counts: Count[]; taken_at: string | null }> {
  const old = await rows<any>(ctx.admin.from('fairness_snapshots').select('counts, taken_at').eq('organization_id', orgId).maybeSingle());
  if (old && Date.now() - Date.parse(old.taken_at) < MONTH) return old;
  const counts: Count[] = jobs.length ? (await rows<any[]>(ctx.admin.rpc('fairness_counts', { p_job_ids: jobs }))).map((row) => ({ dimension: row.dimension, group: row.grp, applied: Number(row.applied), advanced: Number(row.advanced) })) : [];
  // Nothing is shown yet, so there is nothing to keep.
  if (!old && !['gender', 'age', 'disability'].some((d) => safeRatios(counts.filter((row) => row.dimension === d)).some((g) => g.state !== 'not_enough'))) return { counts: [], taken_at: null };
  const taken_at = new Date().toISOString();
  await rows(ctx.admin.from('fairness_snapshots').upsert({ organization_id: orgId, taken_at, counts }));
  return { counts, taken_at };
}

/** Compares how often each group moves forward. Totals only: nobody's own answer is ever shown. */
export default route({
  GET: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.query.org);
    const jobs = await rows<any[]>(ctx.admin.from('jobs').select('id').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(1000));
    const { counts, taken_at } = await monthly(ctx, orgId, jobs.map((job) => job.id));
    const groups = Object.fromEntries(['gender', 'age', 'disability'].map((dimension) => [dimension, safeRatios(counts.filter((row) => row.dimension === dimension))]));
    const mine = new Set(await rows<string[]>(ctx.admin.rpc('appeals_decided_by', { p_org: orgId, p_user: ctx.user.id })));
    const appeals = await rows<any[]>(ctx.admin.from('appeals').select('id, subject, message, status, due_on, answer, created_at').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(200));
    return { groups, taken_at, jobs: jobs.length, appeals: appeals.map((row) => ({ ...row, yours: mine.has(row.id) })) };
  },
  /** Another person in the company answers the appeal. The first decider cannot. */
  PATCH: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.body.organization_id);
    await settleAppeal(ctx, ctx.body.id, ctx.body.status, ctx.body.answer, orgId);
    await nudge(ctx.admin);
    return { ok: true };
  },
});
