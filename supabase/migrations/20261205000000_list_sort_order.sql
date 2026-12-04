-- Lets a household/group manually reorder its own list tiles via
-- press-and-hold drag reordering on the home/group-detail screens,
-- instead of always sorting by created_at. No RLS change needed — the
-- existing "lists write" policy (20261203170100) is a row-level `for
-- all` policy with no column restriction, same as the existing
-- rename/description/status updates already go through.
alter table public.lists add column sort_order integer not null default 0;

-- Backfill: preserve each list's current created_at-desc position as
-- its initial manual order, scoped per owner (household, group, or
-- individual — exactly one of these is set per the table's own check
-- constraint) and per status, so active and archived lists each get
-- their own 0-based ordering and nothing visibly reshuffles the first
-- time this ships.
with ranked as (
  select id,
         row_number() over (
           partition by coalesce(household_id, group_id, owner_id), status
           order by created_at desc
         ) - 1 as rn
  from public.lists
)
update public.lists
set sort_order = ranked.rn
from ranked
where public.lists.id = ranked.id;

create index if not exists lists_sort_order_idx on public.lists (household_id, group_id, owner_id, status, sort_order);
