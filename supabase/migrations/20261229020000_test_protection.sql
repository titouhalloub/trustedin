-- Proof network, part 2: tests that are harder to pass on, and figures that show which questions work badly.
alter table public.assessments add column if not exists draw_count int check (draw_count is null or draw_count between 3 and 60); -- null: every question is asked
alter table public.assessments add column if not exists retake_days int not null default 30 check (retake_days between 0 and 365);
alter table public.assessments add column if not exists max_attempts int not null default 3 check (max_attempts between 1 and 20); -- in twelve months
alter table public.assessments add column if not exists max_shown int not null default 200 check (max_shown between 10 and 100000); -- then a question rests
alter table public.assessment_items add column if not exists shown_count int not null default 0;
alter table public.assessment_items add column if not exists same_as uuid; -- shared by one question in several languages
create index if not exists assessment_items_same on public.assessment_items (same_as) where same_as is not null;
alter table public.assessment_attempts add column if not exists item_ids uuid[]; -- the questions this person was given; null: all of the test's

-- Checked here, so no screen or route can go around it. A test whose result was overturned on appeal does not count.
create or replace function public.attempt_limits() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare a public.assessments; n int; last_try timestamptz;
begin
  select * into a from public.assessments where id = new.assessment_id;
  select count(*), max(coalesce(t.submitted_at, t.started_at)) into n, last_try from public.assessment_attempts t
   where t.assessment_id = new.assessment_id and t.person_id = new.person_id and t.started_at > now() - interval '12 months'
     and not exists (select 1 from public.appeals p where p.subject = 'assessment' and p.subject_ref = t.id::text and p.status = 'upheld');
  if n >= a.max_attempts then raise exception 'RETAKE_LIMIT'; end if;
  if last_try > now() - make_interval(days => a.retake_days) then raise exception 'RETAKE_TOO_SOON'; end if;
  return new;
end $$;
drop trigger if exists attempts_limits on public.assessment_attempts;
create trigger attempts_limits before insert on public.assessment_attempts for each row execute function public.attempt_limits();

-- Starts the test and counts the questions as shown in one step. False when it had already started.
create or replace function public.start_attempt(p_id uuid, p_items uuid[], p_due timestamptz) returns boolean
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  update public.assessment_attempts set status = 'started', started_at = now(), due_at = p_due, item_ids = p_items where id = p_id and status = 'invited';
  if not found then return false; end if;
  update public.assessment_items set shown_count = shown_count + 1 where id = any (p_items);
  return true;
end $$;
revoke all on function public.attempt_limits(), public.start_attempt(uuid, uuid[], timestamptz) from public, anon, authenticated;
grant execute on function public.start_attempt(uuid, uuid[], timestamptz) to service_role;
