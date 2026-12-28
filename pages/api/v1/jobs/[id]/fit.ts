import { employerOf, fail, fitFor, jobRequirements, readJob, route, skillNames } from '@/lib/platform/server';

/** The member's own fit with a job, with every reason. */
export default route({
  GET: async (ctx) => {
    const job = await readJob(ctx, ctx.query.id);
    if (job.status !== 'open' || (job.internal_only && !(await employerOf(ctx.admin, ctx.user.id)).includes(Number(job.organization_id)))) fail(404, 'Job not found.');
    const requirements = await jobRequirements(ctx.admin, job.id);
    if (!requirements.length) return { fit: null };
    const fit = (await fitFor(ctx.admin, job, requirements, [ctx.user.id])).get(ctx.user.id)!;
    return { fit, names: await skillNames(ctx.admin, fit.lines.flatMap((line) => [line.skill_id, ...(line.through ? [line.through] : [])])), organization_id: job.organization_id };
  },
});
