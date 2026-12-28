alter table public.steps add column completed_at timestamptz;

-- Only count recorded completions. Never infer a completion date from a planned date.
create function public.record_completion()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.done then
    new.completed_at := null;
  elsif tg_op = 'INSERT' then
    new.completed_at := now();
  elsif not old.done then
    new.completed_at := now();
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end;
$$;

create trigger record_step_completion before insert or update on public.steps
  for each row execute function public.record_completion();
