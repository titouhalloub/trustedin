-- Turns the data members already have into evidence. Runs after the starter skills, so known names join known skills.
-- Safe to run again: every row remembers where it came from.
insert into public.evidence (person_id, skill_id, level, source, strength, origin)
select s.user_id, x.id, 3, 'self', public.evidence_strength('self'), 'skills:' || s.id
  from public.skills s join public.profiles p on p.id = s.user_id
  cross join lateral (select public.resolve_or_propose_skill(s.name) id) x where x.id is not null
on conflict (origin) do nothing;

insert into public.evidence (person_id, skill_id, level, source, strength, origin)
select p.id, x.id, 3, 'self', public.evidence_strength('self'), 'language:' || p.id || ':' || public.norm_text(l)
  from public.profiles p cross join lateral unnest(coalesce(p.languages, '{}')) l
  cross join lateral (select public.resolve_or_propose_skill(l, 'language') id) x where x.id is not null
on conflict (origin) do nothing;

insert into public.evidence (person_id, skill_id, level, source, strength, issuer_org_id, observed_at, proof_ref, origin)
select c.candidate_id, x.id, public.level_from_text(c.level), 'partner', public.evidence_strength('partner'), c.partner_org_id, c.created_at, c.title, 'credential:' || c.id
  from public.partner_credentials c
  cross join lateral (select case when c.kind = 'assessment' then public.resolve_skill(regexp_replace(c.title, '\s*(assessment|test|évaluation)\s*$', '', 'i'))
    else public.resolve_or_propose_skill(c.title, case when c.kind = 'language' then 'language' else 'skill' end) end id) x
 where c.revoked_at is null and c.kind <> 'placement' and x.id is not null
on conflict (origin) do nothing;

insert into public.evidence (person_id, skill_id, level, source, strength, issuer_id, observed_at, origin)
select e.endorsee_id, x.id, 3, 'endorsement', public.evidence_strength('endorsement'), e.endorser_id, e.created_at, 'endorsement:' || e.id
  from public.endorsements e cross join lateral (select public.resolve_or_propose_skill(e.skill) id) x
 where e.skill is not null and x.id is not null
on conflict (origin) do nothing;
