import { buildSuggestions, fail, id, route, rows, skillNames, text } from '@/lib/platform/server';

export default route({
  GET: async ({ admin, user }) => {
    const items = await buildSuggestions(admin, user.id);
    const skills = items.flatMap((item) => [...(item.reasons.met || []), ...(item.reasons.gaps || []), ...(item.kind === 'skill' ? [item.ref] : []), ...(item.reasons.skill_id ? [item.reasons.skill_id] : [])]);
    return { items, names: await skillNames(admin, skills) };
  },
  PATCH: async ({ admin, user, body }) => {
    if (!['seen', 'dismissed', 'saved', 'acted', 'new'].includes(body.status)) fail(400, 'Unknown answer.');
    const row = await rows(admin.from('recommendations').update({ status: body.status, dismiss_reason: text(body.reason, 200) || null, updated_at: new Date().toISOString() }).eq('id', id(body.id)).eq('person_id', user.id).select('id').maybeSingle());
    return row ? { ok: true } : fail(404, 'Not found.');
  },
});
