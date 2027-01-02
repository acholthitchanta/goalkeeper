-- The order a step appears in within its day, week or month list, set by dragging. Lower comes first.
-- Null until the list is reordered: those steps keep date order after the reordered ones.
alter table public.steps add column position double precision;
