-- Partner "assessed by" credentials count in smart search.
-- Assessed language = full weight, self-declared = 0.7; assessed skills count as matches; small ranking bonus;
-- optional require_assessed criterion; reasons show "Assessed: <title> — <org>".
create or replace function public.candidate_assessed(p_candidate uuid)
returns table(kind text, title text, org text) language sql stable security definer set search_path = public as $$
  select pc.kind, pc.title, o.name
  from public.partner_credentials pc join public.organizations o on o.id = pc.partner_org_id
  where pc.candidate_id = p_candidate and pc.revoked_at is null and o.partner_status = 'approved'
$$;
revoke all on function public.candidate_assessed(uuid) from public, anon;
grant execute on function public.candidate_assessed(uuid) to authenticated, service_role;

create or replace function public.smart_search_candidates(p_criteria jsonb, p_limit integer default 30, p_min integer default 35)
 returns table(id uuid, full_name text, avatar_url text, bio text, headline text, trust_score integer, reputation_points integer, relevance integer, reasons jsonb)
 language plpgsql stable set search_path to 'pg_catalog', 'public'
as $function$
declare
  sk text[] := coalesce((select array_agg(lower(trim(x))) from jsonb_array_elements_text(coalesce(p_criteria->'skills','[]'::jsonb)) x where trim(x) <> ''), '{}');
  kw text[] := coalesce((select array_agg(lower(trim(x))) from jsonb_array_elements_text(coalesce(p_criteria->'keywords','[]'::jsonb)) x where trim(x) <> ''), '{}');
  lc text[] := coalesce((select array_agg(lower(trim(x))) from jsonb_array_elements_text(coalesce(p_criteria->'locations','[]'::jsonb)) x where trim(x) <> ''), '{}');
  lg text[] := coalesce((select array_agg(lower(trim(x))) from jsonb_array_elements_text(coalesce(p_criteria->'languages','[]'::jsonb)) x where trim(x) <> ''), '{}');
  miny int := nullif(p_criteria->>'min_years','')::int;
  maxy int := nullif(p_criteria->>'max_years','')::int;
  otw  text := nullif(lower(coalesce(p_criteria->>'open_to_work','')), '');
  lgw  numeric := least(40, greatest(5, coalesce(nullif(p_criteria->>'language_weight','')::numeric, 5)));
  req_lg boolean := coalesce(nullif(p_criteria->>'require_language','')::boolean, false);
  req_as boolean := coalesce(nullif(p_criteria->>'require_assessed','')::boolean, false);
  w_sk numeric := case when cardinality(sk) > 0 then 45 else 0 end;
  w_kw numeric := case when cardinality(kw) > 0 then 15 else 0 end;
  w_lc numeric := case when cardinality(lc) > 0 then 15 else 0 end;
  w_y  numeric := case when miny is not null or maxy is not null then 15 else 0 end;
  w_o  numeric := case when otw is not null then 5 else 0 end;
  w_lg numeric := case when cardinality(lg) > 0 then lgw else 0 end;
  wtot numeric;
begin
  wtot := w_sk + w_kw + w_lc + w_y + w_o + w_lg;
  if wtot = 0 then return; end if;
  return query
  with base as (
    select p.id pid, p.full_name fname, p.avatar_url av, p.bio pbio, p.headline hl, p.trust_score ts,
      p.reputation_points rp, p.location loc, p.years_experience yrs, p.open_to_work ow, p.languages langs,
      lower(coalesce(p.headline,'') || ' ' || coalesce(p.bio,'')) ptext,
      (select string_agg(lower(s.name), '|') from skills s where s.user_id = p.id) sknames,
      (select string_agg(lower(coalesce(e.title,'') || ' ' || coalesce(e.description,'')), ' ') from experiences e where e.user_id = p.id) exptext
    from profiles p where coalesce(p.role,'') <> 'admin'
  ), m as (
    select b.*,
      array(select x from unnest(sk) x where coalesce(b.sknames,'') like '%'||x||'%' or b.ptext like '%'||x||'%') msk,
      array(select s.name from skills s where s.user_id = b.pid and lower(s.name) like any (array(select '%'||x||'%' from unnest(sk) x))) mskname,
      array(select x from unnest(kw) x where b.ptext like '%'||x||'%' or coalesce(b.exptext,'') like '%'||x||'%' or coalesce(b.sknames,'') like '%'||x||'%') mkw,
      exists (select 1 from unnest(lc) l where lower(coalesce(b.loc,'')) like '%'||l||'%') mloc,
      array(select x from unnest(lg) x where exists (select 1 from unnest(coalesce(b.langs,'{}'::text[])) l where lower(l) = x)) mlg,
      array(select x from unnest(lg) x where exists (select 1 from public.candidate_assessed(b.pid) a where a.kind in ('language','assessment') and lower(a.title) like '%'||x||'%')) malg,
      array(select x from unnest(sk) x where exists (select 1 from public.candidate_assessed(b.pid) a where a.kind in ('skill','assessment') and lower(a.title) like '%'||x||'%')) mask,
      array(select a.title || ' — ' || a.org from public.candidate_assessed(b.pid) a
            where a.kind in ('language','skill','assessment') and exists (select 1 from unnest(lg || sk) x where lower(a.title) like '%'||x||'%')) asm
    from base b
  ), s as (
    select m.*,
      case when w_sk > 0 then (select count(*) from unnest(sk) x where x = any(m.msk) or x = any(m.mask))::numeric / cardinality(sk) else 0 end sk_m,
      case when w_kw > 0 then cardinality(m.mkw)::numeric / cardinality(kw) else 0 end kw_m,
      case when m.mloc then 1 else 0 end lc_m,
      case when w_y = 0 then 0 when m.yrs is null then 0.3
           else greatest(0, 1 - (greatest(coalesce(miny,0) - m.yrs, 0) + greatest(m.yrs - coalesce(maxy,1000), 0)) / 4.0) end y_m,
      case when w_o = 0 then 0 when m.ow = otw then 1 when m.ow is not null then 0.4 else 0 end o_m,
      case when w_lg > 0 then coalesce((select sum(case when x = any(m.malg) then 1.0 when x = any(m.mlg) then 0.7 else 0 end) from unnest(lg) x), 0) / cardinality(lg) else 0 end lg_m
    from m
  ), r as (
    select s.*, round(100 * (w_sk*sk_m + w_kw*kw_m + w_lc*lc_m + w_y*y_m + w_o*o_m + w_lg*lg_m) / wtot)::int raw_rel
    from s
  ), f as (
    select r.*, case when (w_sk > 0 and sk_m = 0) or (req_lg and w_lg > 0 and lg_m = 0)
                       or (req_as and (w_lg > 0 or w_sk > 0) and cardinality(r.malg) + cardinality(r.mask) = 0)
                     then least(raw_rel, 20) else raw_rel end rel from r
  )
  select f.pid, f.fname, f.av, f.pbio, f.hl, f.ts, f.rp, f.rel,
    to_jsonb(array_remove(array[
      case when cardinality(f.asm) > 0 then 'Assessed: ' || array_to_string(f.asm[1:3], '; ') end,
      case when cardinality(f.mskname) > 0 then 'Skills: ' || array_to_string(f.mskname[1:5], ', ')
           when cardinality(f.msk) > 0 then 'Mentions: ' || array_to_string(f.msk, ', ') end,
      case when cardinality(f.mkw) > 0 then 'Keywords: ' || array_to_string(f.mkw, ', ') end,
      case when w_lc > 0 and f.mloc then 'Location: ' || f.loc end,
      case when w_y > 0 and f.yrs is not null and f.y_m >= 1 then f.yrs || ' years of experience'
           when w_y > 0 and f.yrs is not null then f.yrs || ' years (wanted ' || coalesce(miny::text,'0') || case when maxy is not null then '-' || maxy else '+' end || ')' end,
      case when w_o > 0 and f.ow = otw then 'Open to ' || f.ow || ' work' end,
      case when cardinality(f.mlg) > 0 or cardinality(f.malg) > 0 then 'Speaks ' || array_to_string(array(select distinct y from unnest(f.mlg || f.malg) y), ', ') end
    ], null))
  from f
  where f.rel >= p_min
  order by (f.rel * 0.85 + coalesce(f.ts,0) / 1000.0 * 15 + least(cardinality(f.malg) + cardinality(f.mask), 2) * 4) desc
  limit greatest(1, least(p_limit, 100));
end; $function$;
