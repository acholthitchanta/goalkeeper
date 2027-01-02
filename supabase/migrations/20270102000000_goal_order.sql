-- The order goals appear in on the home page. Lower comes first. Reordering rewrites positions as 0, 1, 2…;
-- a new goal defaults to the current time in seconds, so it lands after every reordered goal.
alter table public.goals add column position double precision not null default extract(epoch from now());

-- Existing goals keep the order they were created in.
update public.goals g set position = ranked.n
from (select id, row_number() over (partition by owner order by created_at) - 1 as n from public.goals) ranked
where g.id = ranked.id;
