import { route, rows, skillNames, text } from '@/lib/platform/server';

/** Finds skills by name in English, French or Arabic, and returns the meaning of each level. */
export default route({
  GET: async ({ admin, query }) => {
    if (query.guides) return { guides: await rows(admin.from('skill_level_guides').select('kind, level, lang, description').is('skill_id', null).order('level')) };
    const q = text(query.q, 60);
    if (q.length < 2) return { skills: [] };
    const norm = await rows<string>(admin.rpc('norm_text', { t: q }));
    const found = await rows<any[]>(admin.from('skill_labels').select('skill_id, norm, skill_nodes!inner(status)').like('norm', `%${norm.replace(/[\\%_]/g, '\\$&')}%`).eq('skill_nodes.status', 'active').limit(60));
    const rank = (value: string) => (value === norm ? 0 : value.startsWith(norm) ? 1 : 2);
    const ids = [...new Set(found.sort((a, b) => rank(a.norm) - rank(b.norm) || a.norm.length - b.norm.length).map((row) => row.skill_id as string))].slice(0, 10);
    const names = await skillNames(admin, ids);
    return { skills: ids.map((skill) => names[skill]).filter(Boolean) };
  },
});
