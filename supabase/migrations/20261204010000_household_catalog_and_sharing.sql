-- Household-scoped catalog additions + overrides on global items, plus simple sharing.

alter table public.categories add column household_id uuid references public.households(id) on delete cascade;
alter table public.categories add column default_allowed_units text[];

alter table public.items add column household_id uuid references public.households(id) on delete cascade;
alter table public.items add column allowed_units text[];

alter table public.lists add column description text;
alter table public.households add column share_code text unique;

-- Replace the old global-only unique constraints with ones that allow
-- the same name to exist once globally and once per household.
alter table public.categories drop constraint categories_name_key;
create unique index categories_global_name_key on public.categories (name) where household_id is null;
create unique index categories_household_name_key on public.categories (household_id, name) where household_id is not null;

alter table public.items drop constraint items_name_category_id_key;
create unique index items_global_name_cat_key on public.items (name, category_id) where household_id is null;
create unique index items_household_name_cat_key on public.items (household_id, name, category_id) where household_id is not null;

-- A household's personal tweak to a *global* item/category: rename, recategorize,
-- change unit, or hide it from their own view — without affecting anyone else.
create table public.catalog_item_overrides (
  id uuid primary key default uuid_generate_v4(),
  household_id uuid not null references public.households(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  override_name text,
  override_category_id uuid references public.categories(id),
  override_unit text,
  override_allowed_units text[],
  hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (household_id, item_id)
);

create table public.catalog_category_overrides (
  id uuid primary key default uuid_generate_v4(),
  household_id uuid not null references public.households(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  override_name text,
  hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (household_id, category_id)
);

create index on public.catalog_item_overrides (household_id);
create index on public.catalog_category_overrides (household_id);
create index on public.categories (household_id);
create index on public.items (household_id);
