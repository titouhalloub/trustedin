import { route, rows, skillNames } from '@/lib/platform/server';

/** Skills employers ask for, compared with what members can show, and pay ranges from at least five employers. */
export default route({
  GET: async ({ admin }) => {
    const [skills, pay, roles] = await Promise.all([rows<any[]>(admin.rpc('market_view', {})), rows<any[]>(admin.rpc('pay_ranges', {})), rows<any[]>(admin.from('role_profiles').select('id, name, name_fr, name_ar').is('organization_id', null).limit(500))]);
    // Exact counts of members are only shown from ten upwards.
    return { skills: skills.map((row) => ({ ...row, members: Number(row.members) >= 10 ? Number(row.members) : null })).sort((a, b) => Number(b.jobs_now) - Number(a.jobs_now)).slice(0, 50), pay, roles, names: await skillNames(admin, skills.map((row) => row.skill_id)) };
  },
});
