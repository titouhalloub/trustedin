import { fail, id, isAdmin, nudge, route, rows, settleAppeal, skillNames, type Ctx } from '@/lib/platform/server';

const adminOnly = async (ctx: Ctx) => { if (!(await isAdmin(ctx))) fail(403, 'Admins only.'); };
/** Control room: failed work, new skills, appeals, complaints, and today's Trust Score beside the new one. */
export default route({
  GET: async (ctx) => {
    await adminOnly(ctx); const { admin } = ctx;
    const count = async (query: any) => (await query).count ?? 0;
    const [failed, waiting, proposed, appeals, complaints, models, trust, nodes, evidence, mapped] = await Promise.all([
      rows<any[]>(admin.from('events').select('id, type, attempts, last_error, created_at').eq('status', 'failed').order('id', { ascending: false }).limit(50)),
      count(admin.from('events').select('id', { count: 'exact', head: true }).in('status', ['pending', 'working'])),
      rows<any[]>(admin.from('skill_nodes').select('id, slug, kind, created_at').eq('status', 'proposed').order('created_at').limit(100)),
      rows<any[]>(admin.from('appeals').select('id, subject, subject_ref, message, due_on, organization_id, original_decider').eq('status', 'open').order('due_on').limit(100)),
      rows<any[]>(admin.from('employer_complaints').select('id, kind, detail, created_at, organizations(name)').eq('status', 'open').order('created_at').limit(100)),
      rows<any[]>(admin.from('model_versions').select('kind, version, status, notes').order('kind').order('version')),
      rows<any[]>(admin.from('trust_score_breakdowns').select('total, shadow_total').not('shadow_total', 'is', null).limit(1000)),
      count(admin.from('skill_nodes').select('id', { count: 'exact', head: true }).eq('status', 'active')),
      count(admin.from('evidence').select('id', { count: 'exact', head: true }).eq('status', 'active')),
      count(admin.from('evidence').select('id, skill_nodes!inner(status)', { count: 'exact', head: true }).eq('status', 'active').eq('skill_nodes.status', 'active')),
    ]);
    const change = trust.map((row) => row.shadow_total - row.total);
    return {
      failed, waiting, proposed, complaints, models, skills: nodes, evidence, mapped: evidence ? Math.round((100 * mapped) / evidence) : null, names: await skillNames(admin, proposed.map((row) => row.id)),
      appeals: appeals.map(({ original_decider, ...row }) => ({ ...row, yours: original_decider === ctx.user.id, late: row.due_on < new Date().toISOString().slice(0, 10) })),
      trust: change.length ? { members: change.length, average: Math.round(change.reduce((a, b) => a + b, 0) / change.length), up: change.filter((n) => n > 0).length, down: change.filter((n) => n < 0).length } : null,
    };
  },
  PATCH: async (ctx) => {
    await adminOnly(ctx); const { admin, user, body } = ctx;
    if (body.type === 'event') await rows(admin.from('events').update({ status: 'pending', attempts: 0, run_at: new Date().toISOString() }).eq('id', Number(body.id)).eq('status', 'failed'));
    else if (body.type === 'skill') {
      const skill = id(body.id);
      if (body.action === 'approve') await rows(admin.from('skill_nodes').update({ status: 'active' }).eq('id', skill).eq('status', 'proposed'));
      else if (body.action === 'retire') await rows(admin.from('skill_nodes').update({ status: 'retired' }).eq('id', skill).eq('status', 'proposed'));
      else if (body.action === 'merge') {
        const into = id(body.into, 'Choose the skill to join it with.');
        if (into === skill) fail(400, 'Choose the skill to join it with.');
        await rows(admin.rpc('merge_skill', { p_from: skill, p_into: into }));
      } else fail(400, 'Unknown action.');
    } else if (body.type === 'appeal') {
      await settleAppeal(ctx, body.id, body.status, body.answer);
    } else if (body.type === 'complaint') {
      if (!['upheld', 'dismissed'].includes(body.status)) fail(400, 'Unknown answer.');
      await rows(admin.from('employer_complaints').update({ status: body.status, decided_by: user.id, decided_at: new Date().toISOString() }).eq('id', id(body.id)).eq('status', 'open'));
    } else fail(400, 'Unknown action.');
    await nudge(admin);
    return { ok: true };
  },
});
