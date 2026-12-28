import { agreedEmployees, computeStates, day, fail, fitFor, id, issuerStrength, addEvidence, nudge, number, orgRole, route, rows, skillNames, text, visibleJobs } from '@/lib/platform/server';

export default route({
  GET: async (ctx) => {
    const { orgId, role } = await orgRole(ctx, ctx.query.org);
    const people = await agreedEmployees(ctx, orgId);
    if (ctx.query.person) {
      const person = people.find((p) => p.id === ctx.query.person && p.agreed) ?? fail(404, 'This person has not agreed to share their skills with you.');
      const [states, plans, onboarding, open] = await Promise.all([
        computeStates(ctx.admin, [person.id], false),
        rows<any[]>(ctx.admin.from('learning_plans').select('id, skill_id, target_level, level_before, level_after, status, due_on, completed_at, check_30, check_90').eq('person_id', person.id).eq('organization_id', orgId).order('created_at', { ascending: false })),
        rows(ctx.admin.from('onboarding_plans').select('id, starts_on, tasks').eq('person_id', person.id).eq('organization_id', orgId).maybeSingle()),
        visibleJobs(ctx.admin, person.id),
      ]);
      const moves = [];
      for (const { job, requirements } of open.filter((item) => Number(item.job.organization_id) === orgId).slice(0, 20)) {
        const fit = (await fitFor(ctx.admin, job, requirements, [person.id])).get(person.id)!;
        moves.push({ id: job.id, title: job.title, low: fit.low, high: fit.high });
      }
      const skills = [...states.get(person.id)!].map(([skill_id, s]) => ({ skill_id, level: s.level, confidence: s.confidence }));
      return { person, skills, plans, onboarding, moves: moves.sort((a, b) => b.low + b.high - a.low - a.high).slice(0, 5), names: await skillNames(ctx.admin, [...skills, ...plans].map((row) => row.skill_id)) };
    }
    const [roles, cohorts] = await Promise.all([
      rows(ctx.admin.from('role_profiles').select('id, name, name_fr, name_ar').or(`organization_id.is.null,organization_id.eq.${orgId}`).order('name').limit(500)),
      rows(ctx.admin.from('cohorts').select('id, name, kind, starts_on, ends_on, cohort_members(person_id)').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(50)),
    ]);
    return { role, people, roles, cohorts };
  },
  POST: async (ctx) => {
    const { admin, user, body } = ctx; const { orgId } = await orgRole(ctx, body.organization_id);
    if (body.action === 'cohort') {
      const name = text(body.name, 120);
      if (name.length < 3 || !['internship', 'graduate', 'school'].includes(body.kind)) fail(400, 'Give the group a name and a type.');
      await rows(admin.from('cohorts').insert({ organization_id: orgId, name, kind: body.kind, starts_on: day(body.starts_on), ends_on: day(body.ends_on) }));
      return { ok: true };
    }
    const person = (await agreedEmployees(ctx, orgId)).find((p) => p.id === body.person) ?? fail(404, 'Person not found.');
    if (body.action === 'cohort_member') {
      const cohort = await rows(admin.from('cohorts').select('id').eq('id', id(body.cohort_id)).eq('organization_id', orgId).maybeSingle());
      if (!cohort) fail(404, 'Group not found.');
      await rows(admin.from('cohort_members').upsert({ cohort_id: body.cohort_id, person_id: person.id }));
      return { ok: true };
    }
    if (body.action === 'manager_rating') {
      if (!person.agreed) fail(403, 'This person has not agreed to share their skills with you.');
      const level = number(body.level, 0, 5); const example = text(body.example, 500);
      if (level === null || example.length < 10) return fail(400, 'Choose a level and describe one real example.');
      await addEvidence(admin, { person_id: person.id, skill_id: id(body.skill_id), level, source: 'manager', strength: await issuerStrength(admin, 'manager', orgId), issuer_org_id: orgId, issuer_id: user.id, proof_ref: example, origin: `manager:${orgId}:${person.id}:${body.skill_id}:${new Date().toISOString().slice(0, 7)}`, months: 24 });
      await nudge(admin);
      return { ok: true };
    }
    return fail(400, 'Unknown action.');
  },
  PATCH: async (ctx) => {
    const { admin, body } = ctx; const { orgId } = await orgRole(ctx, body.organization_id);
    const change: any = {};
    if (['candidate', 'employee'].includes(body.relation)) change.relation = body.relation;
    if (body.team !== undefined) change.team = text(body.team, 80) || null;
    if (body.role_profile_id !== undefined) {
      if (body.role_profile_id && !(await rows(admin.from('role_profiles').select('id').eq('id', id(body.role_profile_id)).or(`organization_id.is.null,organization_id.eq.${orgId}`).maybeSingle()))) fail(404, 'Role not found.');
      change.role_profile_id = body.role_profile_id || null;
    }
    const row = await rows(admin.from('org_member_links').update(change).eq('organization_id', orgId).eq('user_id', id(body.person)).eq('status', 'accepted').select('user_id').maybeSingle());
    if (!row) fail(404, 'Person not found.');
    // The agreement was given as an employee, so it ends with the job. Coming back needs a new one.
    if (change.relation === 'candidate') await rows(admin.from('consents').insert({ person_id: id(body.person), purpose: 'development', organization_id: orgId, granted: false }));
    return { ok: true };
  },
});
