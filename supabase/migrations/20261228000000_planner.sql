create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  motivation text not null default '',
  meaning text not null default '',
  photo text check (photo like owner::text || '/%' and split_part(photo,'/',2) = id::text),
  created_at timestamptz not null default now(),
  unique (owner,id)
);

create table public.steps (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid(),
  goal_id uuid not null,
  parent_id uuid,
  level text not null check (level in ('monthly','weekly','daily')),
  parent_level text generated always as (
    case level when 'weekly' then 'monthly' when 'daily' then 'weekly' end
  ) stored,
  title text not null check (length(trim(title)) between 1 and 200),
  scheduled date not null,
  minutes integer check (minutes between 1 and 1440),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  unique(owner,goal_id,id,level),
  foreign key (owner,goal_id) references public.goals(owner,id) on delete cascade,
  foreign key (owner,goal_id,parent_id,parent_level)
    references public.steps(owner,goal_id,id,level),
  check (level <> 'monthly' or parent_id is null)
);

create index steps_calendar on public.steps(owner,level,scheduled);
alter table public.goals enable row level security;
alter table public.steps enable row level security;
revoke all on public.goals, public.steps from anon, public;
grant select,insert,update,delete on public.goals, public.steps to authenticated;
create policy personal_goals on public.goals for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy personal_steps on public.steps for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('goal-photos','goal-photos',false,10485760,array['image/jpeg','image/png','image/webp']);

create policy read_own_covers on storage.objects for select to authenticated
  using (bucket_id = 'goal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy upload_own_covers on storage.objects for insert to authenticated
  with check (bucket_id = 'goal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy remove_own_covers on storage.objects for delete to authenticated
  using (bucket_id = 'goal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
