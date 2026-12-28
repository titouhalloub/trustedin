import { all, fail, jobRequirements, managedJob, route, rows, runMatch, skillNames } from '@/lib/platform/server';
import { enforceRateLimit } from '@/lib/rateLimit';

/** Everyone who may be compared with this job, best first, with the reasons and what to check next. */
export default route({
  GET: async (ctx) => {
    const job = await managedJob(ctx, ctx.query.id);
    const requirements = await jobRequirements(ctx.admin, job.id);
    const run = await rows<any>(ctx.admin.from('match_runs').select('id, created_at, people').eq('job_id', job.id).order('created_at', { ascending: false }).limit(1).maybeSingle());
    if (!run) return { job, run: null, people: [], names: {}, has_requirements: requirements.length > 0 };
    // Someone who has since withdrawn their agreement or application is no longer in the pool.
    const [results, pool, applications] = await Promise.all([
      all<any>(() => ctx.admin.from('match_results').select('person_id, fit_low, fit_high, candidate_fit, reasons, open_checks, profiles(full_name, username, headline, avatar_url, trust_score)').eq('run_id', run.id).order('person_id')),
      rows<any[]>(ctx.admin.rpc('match_pool', { p_job: job.id })),
      all<any>(() => ctx.admin.from('job_applications').select('candidate_id, status').eq('job_id', job.id).order('id')),
    ]);
    const allowed = new Set(pool.map((row) => row.person_id)); const stage = new Map(applications.map((row) => [row.candidate_id, row.status]));
    const people = results.filter((row) => allowed.has(row.person_id)).map((row) => ({ ...row, stage: stage.get(row.person_id) || null, middle: (Number(row.fit_low) + Number(row.fit_high)) / 2 }))
      .sort((a, b) => b.middle - a.middle || Number(b.fit_low) - Number(a.fit_low));
    // Says so when someone new or a new proof is not in this list yet.
    const listed = new Set(results.map((row) => row.person_id)); let stale = pool.some((row) => !listed.has(row.person_id));
    for (let i = 0; i < people.length && !stale; i += 100) stale = (await rows<any[]>(ctx.admin.from('evidence').select('id').in('person_id', people.slice(i, i + 100).map((row) => row.person_id)).gt('created_at', run.created_at).limit(1))).length > 0;
    return { job, run, stale, people, has_requirements: requirements.length > 0, names: await skillNames(ctx.admin, [...requirements.map((need) => need.skill_id), ...results.flatMap((row) => row.reasons.lines.flatMap((line: any) => [line.skill_id, line.through].filter(Boolean)))]) };
  },
  POST: async (ctx) => {
    const job = await managedJob(ctx, ctx.query.id);
    if (!(await enforceRateLimit(ctx.admin, ctx.res, { action: 'match-run', userId: ctx.user.id, max: 60, windowSeconds: 3600 }))) return;
    return { run: (await runMatch(ctx.admin, job, ctx.user.id)) ?? fail(400, 'Add the skills this job needs first.') };
  },
});
