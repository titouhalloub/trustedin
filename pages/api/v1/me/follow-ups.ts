import { consentNow } from '@/lib/moat/server';
import { fail, id, number, route, rows, text } from '@/lib/platform/server';

/** The employee's side after a hire: agree or not, confirm the start date, and answer three short check-ins. */
export default route({
  GET: async ({ admin, user }) => {
    const [placements, complaints, results] = await Promise.all([
      rows<any[]>(admin.from('placements').select('id, organization_id, started_on, person_confirmed_at, status, jobs(title), organizations(name)').eq('person_id', user.id).order('created_at', { ascending: false }).limit(50)),
      rows<any[]>(admin.from('employer_complaints').select('id, kind, detail, status, employer_answer, answered_at, solved_at, created_at, organizations(name)').eq('person_id', user.id).order('created_at', { ascending: false }).limit(50)),
      consentNow(admin, user.id, 'research'),
    ]);
    const asked = placements.length ? await rows<any[]>(admin.from('follow_ups').select('id, placement_id, day, side, due_on, status, still_employed, rating, note').in('placement_id', placements.map((row) => row.id)).order('day')) : [];
    const agreed = Object.fromEntries(await Promise.all([...new Set(placements.map((row) => Number(row.organization_id)))].map(async (org) => [org, await consentNow(admin, user.id, 'follow_up', org)])));
    // The employee also sees what the employer answered. The employer never sees what the employee answered.
    // A cancelled hire stays listed while the agreement stands, so it can always be taken back.
    return { placements: placements.filter((row) => row.status !== 'cancelled' || agreed[Number(row.organization_id)]).map((row) => ({ ...row, agreed: agreed[Number(row.organization_id)], follow_ups: asked.filter((question) => question.placement_id === row.id) })), complaints, results_agreed: results };
  },
  POST: async ({ admin, user, body }) => {
    if (body.action === 'results') {
      if (typeof body.granted !== 'boolean') fail(400, 'Choose what you agree to.');
      await rows(admin.from('consents').insert({ person_id: user.id, purpose: 'research', organization_id: null, granted: body.granted }));
      return { ok: true };
    }
    if (body.action === 'answer') {
      if (typeof body.still_employed !== 'boolean') fail(400, 'Say whether you still work there.');
      const { error } = await admin.rpc('answer_follow_up', { p_id: id(body.id), p_by: user.id, p_still: body.still_employed, p_rating: number(body.rating, 1, 5), p_note: text(body.note, 1000) || null });
      if (/NOT_OPEN|NO_CONSENT|WRONG_SIDE/.test(error?.message || '')) fail(409, 'This question is closed.');
      if (error) throw error;
      return { ok: true };
    }
    if (body.action === 'solved') {
      const done = await rows(admin.from('employer_complaints').update({ solved_at: new Date().toISOString() }).eq('id', id(body.id)).eq('person_id', user.id).eq('status', 'upheld').is('solved_at', null).select('id').maybeSingle());
      return done ? { ok: true } : fail(404, 'Not found.');
    }
    const placement = await rows<any>(admin.from('placements').select('id, organization_id, started_on, status').eq('id', id(body.placement)).eq('person_id', user.id).maybeSingle()) ?? fail(404, 'Not found.');
    if (body.action === 'consent') {
      if (typeof body.granted !== 'boolean') fail(400, 'Choose what you agree to.');
      await rows(admin.from('consents').insert({ person_id: user.id, purpose: 'follow_up', organization_id: placement.organization_id, granted: body.granted }));
      return { ok: true };
    }
    if (body.action === 'confirm_start') {
      if (placement.status === 'cancelled') fail(404, 'Not found.');
      if (!placement.started_on || placement.started_on !== body.started_on) fail(409, 'The start date has changed. Please look again.');
      if (placement.started_on > new Date().toISOString().slice(0, 10)) fail(409, 'You can confirm this from your first day at work.');
      await rows(admin.from('placements').update({ person_confirmed_at: new Date().toISOString() }).eq('id', placement.id).eq('started_on', placement.started_on));
      return { ok: true };
    }
    return fail(400, 'Unknown action.');
  },
});
