-- Captures when an item was last checked off as bought, so a future
-- monthly-usage report can look at "item X was bought on these dates"
-- across lists, without having to infer it from created_at or guess from
-- status alone. Cleared back to null if someone unchecks it.
alter table public.list_items add column bought_at timestamptz;

create index on public.list_items (item_id, bought_at) where bought_at is not null;
