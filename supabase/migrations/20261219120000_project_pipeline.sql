-- Team hiring pipeline: candidates per organization project, with stage and note.
create table if not exists public.project_pipeline (
  id uuid primary key default gen_random_uuid(),
  project_id bigint not null references public.recruiter_projects(id) on delete cascade,
  organization_id bigint not null references public.organizations(id) on delete cascade,
  candidate_id uuid references public.profiles(id) on delete cascade,
  imported_id uuid references public.org_imported_candidates(id) on delete cascade,
  stage text not null default 'shortlist' check (stage in ('shortlist','interview','placed')),
  note text check (note is null or char_length(note) <= 1000),
  added_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_pipeline_one_subject check ((candidate_id is not null) <> (imported_id is not null))
);
create unique index if not exists project_pipeline_member on public.project_pipeline (project_id, candidate_id) where candidate_id is not null;
create unique index if not exists project_pipeline_imported on public.project_pipeline (project_id, imported_id) where imported_id is not null;
create index if not exists project_pipeline_org on public.project_pipeline (organization_id, project_id);
alter table public.project_pipeline enable row level security;
create policy "org members read pipeline" on public.project_pipeline for select to authenticated
  using (public.org_role(organization_id) in ('owner','recruiter','viewer'));
-- writes go through server routes that check owner/recruiter role.
