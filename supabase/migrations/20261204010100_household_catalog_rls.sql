alter table public.catalog_item_overrides enable row level security;
alter table public.catalog_category_overrides enable row level security;

create policy "item_overrides household" on public.catalog_item_overrides for all
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "category_overrides household" on public.catalog_category_overrides for all
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- Items/categories: a household may only insert rows scoped to a household it
-- belongs to (or, for global seed data, household_id stays null — left as-is,
-- app no longer creates those from the client, but existing global rows and
-- the insert path itself aren't removed).
drop policy "items insert" on public.items;
create policy "items insert" on public.items for insert
  with check (
    household_id is null or public.is_household_member(household_id)
  );
create policy "items update own household" on public.items for update
  using (household_id is not null and public.is_household_member(household_id))
  with check (household_id is not null and public.is_household_member(household_id));
create policy "items delete own household" on public.items for delete
  using (household_id is not null and public.is_household_member(household_id));

drop policy "categories read" on public.categories;
create policy "categories read" on public.categories for select
  using (household_id is null or public.is_household_member(household_id));
create policy "categories insert" on public.categories for insert
  with check (household_id is null or public.is_household_member(household_id));
create policy "categories update own household" on public.categories for update
  using (household_id is not null and public.is_household_member(household_id))
  with check (household_id is not null and public.is_household_member(household_id));
create policy "categories delete own household" on public.categories for delete
  using (household_id is not null and public.is_household_member(household_id));

drop policy "items read" on public.items;
create policy "items read" on public.items for select
  using (household_id is null or public.is_household_member(household_id));

-- Households: allow reading another household's row by share_code (needed for
-- import-by-code), but only the code + name, not full row — handled by a
-- narrow lookup function instead of widening the SELECT policy.
create or replace function public.household_id_for_share_code(code text)
returns uuid language sql security definer stable as $$
  select id from public.households where share_code = code;
$$;

create or replace function public.household_name_for_share_code(code text)
returns text language sql security definer stable as $$
  select name from public.households where share_code = code;
$$;

-- Read another household's catalog overrides/items *only* via a valid share
-- code lookup (security-definer functions below), not via direct table RLS.
create or replace function public.shared_items_for_code(code text)
returns setof public.items language sql security definer stable as $$
  select i.* from public.items i
  join public.households h on h.id = i.household_id
  where h.share_code = code;
$$;

create or replace function public.shared_item_overrides_for_code(code text)
returns setof public.catalog_item_overrides language sql security definer stable as $$
  select o.* from public.catalog_item_overrides o
  join public.households h on h.id = o.household_id
  where h.share_code = code;
$$;

create or replace function public.shared_categories_for_code(code text)
returns setof public.categories language sql security definer stable as $$
  select c.* from public.categories c
  join public.households h on h.id = c.household_id
  where h.share_code = code;
$$;
