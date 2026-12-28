import { all, day, fail, list, nudge, number, route, rows, text } from '@/lib/platform/server';

const pick = (value: unknown, options: string[]) => (options.includes(value as string) ? value as string : null);
/** What the member wants from a job, and what they agree to. Every change of agreement is kept as a new line. */
export default route({
  GET: async ({ admin, user }) => {
    const [preferences, log, links, answers] = await Promise.all([
      rows(admin.from('candidate_preferences').select('*').eq('person_id', user.id).maybeSingle()),
      all<any>(() => admin.from('consents').select('purpose, organization_id, granted, created_at').eq('person_id', user.id).order('id')),
      rows<any[]>(admin.from('org_member_links').select('organization_id, relation, organizations(name)').eq('user_id', user.id).eq('status', 'accepted')),
      rows(admin.from('fairness_answers').select('gender, age_band, disability').eq('person_id', user.id).maybeSingle()),
    ]);
    const now: Record<string, boolean> = {};
    for (const row of log) now[row.organization_id ? `${row.purpose}:${row.organization_id}` : row.purpose] = row.granted;
    return { preferences, consents: now, employers: links.map((row) => ({ id: row.organization_id, name: row.organizations?.name, relation: row.relation })), fairness: answers };
  },
  PUT: async ({ admin, user, body }) => {
    const currency = text(body.pay_currency, 3).toUpperCase();
    if (currency && !/^[A-Z]{3}$/.test(currency)) fail(400, 'Use a three-letter currency code, such as DZD or EUR.');
    await rows(admin.from('candidate_preferences').upsert({
      person_id: user.id, roles: list(body.roles), places: list(body.places), work_types: list(body.work_types), shifts: list(body.shifts), work_countries: list(body.work_countries), licences: list(body.licences),
      remote: pick(body.remote, ['any', 'remote', 'hybrid', 'on-site']) || 'any', min_pay: number(body.min_pay, 0, 1e9), pay_currency: currency || null, pay_period: pick(body.pay_period, ['hourly', 'monthly', 'annual']),
      available_from: day(body.available_from), early_career: body.early_career === true, updated_at: new Date().toISOString(),
    }));
    return { ok: true };
  },
  PATCH: async ({ admin, user, body }) => {
    if (body.fairness) {
      const f = body.fairness;
      const row = { gender: pick(f.gender, ['woman', 'man', 'other']), age_band: pick(f.age_band, ['under_30', '30_49', '50_plus']), disability: pick(f.disability, ['yes', 'no']) };
      if (!row.gender && !row.age_band && !row.disability) await rows(admin.from('fairness_answers').delete().eq('person_id', user.id));
      else await rows(admin.from('fairness_answers').upsert({ person_id: user.id, ...row, updated_at: new Date().toISOString() }));
      return { ok: true };
    }
    const purpose = pick(body.purpose, ['matching', 'development', 'fairness', 'research']);
    if (!purpose || typeof body.granted !== 'boolean') return fail(400, 'Choose what you agree to.');
    const organization_id = purpose === 'development' ? number(body.organization_id, 1, 1e15) : null;
    if (purpose === 'development') {
      const link = organization_id && await rows<any>(admin.from('org_member_links').select('relation').eq('user_id', user.id).eq('organization_id', organization_id).eq('status', 'accepted').maybeSingle());
      // Only an employee can agree to this. Taking it back is always possible.
      if (!link || (body.granted && link.relation !== 'employee')) fail(404, 'You are not linked with this organization.');
    }
    await rows(admin.from('consents').insert({ person_id: user.id, purpose, organization_id, granted: body.granted }));
    // Taking back an agreement works at once: saved results for jobs the person did not apply to are removed.
    if (purpose === 'matching' && !body.granted) {
      const applied = (await rows<any[]>(admin.from('job_applications').select('job_id').eq('candidate_id', user.id).limit(1000))).map((row) => row.job_id);
      let old = admin.from('match_results').delete().eq('person_id', user.id);
      if (applied.length) old = old.not('job_id', 'in', `(${applied.join(',')})`);
      await rows(old);
    }
    if (purpose === 'fairness' && !body.granted) await rows(admin.from('fairness_answers').delete().eq('person_id', user.id));
    await nudge(admin);
    return { ok: true };
  },
});
