import { factShare } from '@/lib/moat/rules';
import { consentNow } from '@/lib/moat/server';
import { day, fail, id, notify, number, orgRole, route, rows, text } from '@/lib/platform/server';

/** The employer's side after a hire. Answers help to judge the tests and proofs, never the person: they are not part of any score. */
export default route({
  GET: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.query.org); const { admin } = ctx;
    const [placements, complaints, reuse] = await Promise.all([
      rows<any[]>(admin.from('placements').select('id, person_id, started_on, person_confirmed_at, status, jobs(title), profiles!placements_person_id_fkey(full_name)').eq('organization_id', orgId).neq('status', 'cancelled').order('created_at', { ascending: false }).limit(200)),
      // Who complained, what they wrote and for which job is not shown: a job can have a single applicant.
      rows<any[]>(admin.from('employer_complaints').select('id, kind, created_at, employer_answer, solved_at').eq('organization_id', orgId).eq('status', 'upheld').order('created_at', { ascending: false }).limit(100)),
      rows<any>(admin.rpc('proof_reuse', { p_org: orgId })),
    ]);
    const asked = placements.length ? await rows<any[]>(admin.from('follow_ups').select('id, placement_id, day, due_on, status, still_employed, rating, note').eq('side', 'employer').in('placement_id', placements.map((row) => row.id)).order('day')) : [];
    const agreed = new Map(await Promise.all(placements.map(async (row) => [row.id, await consentNow(admin, row.person_id, 'follow_up', orgId)] as const)));
    return {
      placements: placements.map(({ person_id: _, profiles, ...row }) => ({ ...row, name: profiles?.full_name || 'Member', agreed: agreed.get(row.id), follow_ups: asked.filter((question) => question.placement_id === row.id) })),
      complaints: complaints.map((row) => ({ ...row, created_at: String(row.created_at).slice(0, 7) })), reuse: { ...reuse, share: factShare(reuse.accepted, reuse.choices, 1) },
    };
  },
  POST: async (ctx) => {
    const { orgId } = await orgRole(ctx, ctx.body.organization_id); const { admin, user, body } = ctx;
    if (body.action === 'complaint') {
      const answer = text(body.answer, 2000);
      if (answer.length < 10) fail(400, 'Write what you did about it.');
      const row = await rows<any>(admin.from('employer_complaints').update({ employer_answer: answer, answered_at: new Date().toISOString() }).eq('id', id(body.id)).eq('organization_id', orgId).eq('status', 'upheld').is('solved_at', null).select('person_id').maybeSingle()) ?? fail(404, 'Not found.');
      if (row.person_id) await notify(admin, row.person_id, 'after_hire', null);
      return { ok: true };
    }
    if (body.action === 'start') {
      const start = day(body.started_on); const today = Date.now();
      if (!start || Date.parse(start) < today - 366 * 86400000 || Date.parse(start) > today + 366 * 86400000) return fail(400, 'Choose a start date within one year.');
      const placement = await rows<any>(admin.from('placements').select('id, person_id').eq('id', id(body.placement)).eq('organization_id', orgId).eq('status', 'active').maybeSingle()) ?? fail(404, 'Not found.');
      if (placement.person_id === user.id) fail(403, 'Someone else has to do this for you.');
      await rows(admin.rpc('set_start_date', { p_placement: placement.id, p_start: start, p_by: user.id }));
      await notify(admin, placement.person_id, 'after_hire', user.id);
      return { ok: true };
    }
    if (body.action === 'answer') {
      if (typeof body.still_employed !== 'boolean') fail(400, 'Say whether the person still works with you.');
      const question = await rows<any>(admin.from('follow_ups').select('id, placements!inner(organization_id)').eq('id', id(body.id)).eq('side', 'employer').eq('placements.organization_id', orgId).maybeSingle()) ?? fail(404, 'Not found.');
      const { error } = await admin.rpc('answer_follow_up', { p_id: question.id, p_by: user.id, p_still: body.still_employed, p_rating: number(body.rating, 1, 5), p_note: text(body.note, 1000) || null });
      if (/NOT_OPEN|NO_CONSENT|WRONG_SIDE/.test(error?.message || '')) fail(409, 'This question is closed.');
      if (error) throw error;
      return { ok: true };
    }
    return fail(400, 'Unknown action.');
  },
});
