-- Free-form notes for each calendar day, one row per user per day.
create table public.days (
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  notes text not null default '' check (length(notes) <= 10000),
  updated_at timestamptz not null default now(),
  primary key (owner, day)
);

alter table public.days enable row level security;
revoke all on public.days from anon, public;
grant select, insert, update, delete on public.days to authenticated;
create policy personal_days on public.days for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
