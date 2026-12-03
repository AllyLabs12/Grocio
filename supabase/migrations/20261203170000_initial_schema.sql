-- Extensions
create extension if not exists "uuid-ossp";

-- ============ CORE IDENTITY ============

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  default_household_id uuid, -- fk added after households exists
  created_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

alter table public.profiles
  add constraint profiles_default_household_fkey
  foreign key (default_household_id) references public.households(id) on delete set null;

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Event groups (potluck mode)
create table public.groups (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'contributor' check (role in ('contributor','viewer')),
  household_id uuid references public.households(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- ============ CATEGORY / ITEM CATALOG ============

create table public.categories (
  id uuid primary key default uuid_generate_v4(),
  name text not null unique,
  sort_order int not null default 0
);

create table public.items (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  category_id uuid references public.categories(id) on delete set null,
  default_unit text, -- g, kg, ml, l, pc, pack, etc (free text, validated in app)
  barcode text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (name, category_id)
);

create table public.brands (
  id uuid primary key default uuid_generate_v4(),
  item_id uuid not null references public.items(id) on delete cascade,
  name text not null,
  created_by uuid references public.profiles(id),
  household_id uuid references public.households(id) on delete cascade, -- null = global/shared suggestion
  created_at timestamptz not null default now(),
  unique (item_id, name, household_id)
);

-- Per-household/user "last used" defaults so quick-add learns over time
create table public.item_preferences (
  id uuid primary key default uuid_generate_v4(),
  household_id uuid references public.households(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  last_unit text,
  last_quantity numeric,
  last_brand_id uuid references public.brands(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (household_id, item_id)
);

-- Price history log (separate from items; see product-plan.md 2a)
create table public.price_entries (
  id uuid primary key default uuid_generate_v4(),
  item_id uuid not null references public.items(id) on delete cascade,
  store text,
  unit_price numeric,
  quantity numeric,
  unit text,
  source text not null default 'manual' check (source in ('manual','receipt_import')),
  recorded_by uuid references public.profiles(id),
  recorded_at timestamptz not null default now()
);

-- ============ LISTS ============

create table public.lists (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  list_type text not null check (list_type in ('recurring','ad_hoc','event','recipe_derived')),
  household_id uuid references public.households(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  owner_id uuid references public.profiles(id) on delete cascade, -- for individual (no household) lists
  cycle_label text, -- e.g. "December 2026", only meaningful for recurring lists
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  check (
    (household_id is not null)::int + (group_id is not null)::int + (owner_id is not null)::int = 1
  )
);

create table public.list_items (
  id uuid primary key default uuid_generate_v4(),
  list_id uuid not null references public.lists(id) on delete cascade,
  item_id uuid references public.items(id) on delete set null, -- nullable: free-text custom items
  custom_name text, -- used when item_id is null
  category_id uuid references public.categories(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  custom_brand_name text,
  quantity numeric,
  unit text,
  note text,
  status text not null default 'pending' check (status in ('pending','bought')),
  added_by uuid references public.profiles(id),
  assigned_to uuid references public.profiles(id), -- "who's buying" / claimed by
  claimed_for_people int, -- event mode: quantity for X people
  created_at timestamptz not null default now(),
  check (item_id is not null or custom_name is not null)
);

-- ============ RECIPES ============

create table public.recipes (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  servings int not null default 1,
  tags text[] not null default '{}',
  steps text[] not null default '{}',
  photo_url text,
  household_id uuid references public.households(id) on delete cascade,
  owner_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((household_id is not null) or (owner_id is not null))
);

create table public.recipe_ingredients (
  id uuid primary key default uuid_generate_v4(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  item_id uuid references public.items(id) on delete set null,
  custom_name text,
  category_id uuid references public.categories(id) on delete set null,
  quantity numeric not null,
  unit text,
  check (item_id is not null or custom_name is not null)
);

-- ============ INDEXES ============
create index on public.household_members (user_id);
create index on public.group_members (user_id);
create index on public.items (category_id);
create index on public.brands (item_id);
create index on public.price_entries (item_id, recorded_at desc);
create index on public.lists (household_id);
create index on public.lists (group_id);
create index on public.lists (owner_id);
create index on public.list_items (list_id);
create index on public.recipe_ingredients (recipe_id);
