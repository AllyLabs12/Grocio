-- Helper: is user a member of a household?
create or replace function public.is_household_member(hh_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.household_members
    where household_id = hh_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_group_member(grp_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.group_members
    where group_id = grp_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_group_contributor(grp_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.group_members
    where group_id = grp_id and user_id = auth.uid() and role = 'contributor'
  );
$$;

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.brands enable row level security;
alter table public.item_preferences enable row level security;
alter table public.price_entries enable row level security;
alter table public.lists enable row level security;
alter table public.list_items enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;

-- Profiles: users can see/update their own profile; can see profiles of people who share a household/group
create policy "profiles self" on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles shared" on public.profiles for select
  using (
    exists (
      select 1 from public.household_members hm1
      join public.household_members hm2 on hm1.household_id = hm2.household_id
      where hm1.user_id = profiles.id and hm2.user_id = auth.uid()
    )
    or exists (
      select 1 from public.group_members gm1
      join public.group_members gm2 on gm1.group_id = gm2.group_id
      where gm1.user_id = profiles.id and gm2.user_id = auth.uid()
    )
  );

-- Households: members only
create policy "households member read" on public.households for select
  using (public.is_household_member(id));
create policy "households create" on public.households for insert
  with check (created_by = auth.uid());
create policy "households member update" on public.households for update
  using (public.is_household_member(id));

create policy "household_members read" on public.household_members for select
  using (public.is_household_member(household_id));
create policy "household_members manage" on public.household_members for all
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));
-- allow the creator to insert themselves as first member (bootstrap)
create policy "household_members bootstrap insert" on public.household_members for insert
  with check (user_id = auth.uid());

-- Groups
create policy "groups member read" on public.groups for select
  using (public.is_group_member(id));
create policy "groups create" on public.groups for insert
  with check (created_by = auth.uid());
create policy "group_members read" on public.group_members for select
  using (public.is_group_member(group_id));
create policy "group_members bootstrap insert" on public.group_members for insert
  with check (user_id = auth.uid());
create policy "group_members manage" on public.group_members for update
  using (public.is_group_member(group_id));

-- Categories & items: readable by all authenticated users (shared global catalog), writable by authenticated users
create policy "categories read" on public.categories for select using (auth.role() = 'authenticated');
create policy "items read" on public.items for select using (auth.role() = 'authenticated');
create policy "items insert" on public.items for insert with check (auth.role() = 'authenticated');
create policy "brands read" on public.brands for select using (auth.role() = 'authenticated');
create policy "brands insert" on public.brands for insert with check (auth.role() = 'authenticated');

-- Item preferences: scoped to the user's household
create policy "item_prefs household" on public.item_preferences for all
  using (household_id is null or public.is_household_member(household_id))
  with check (household_id is null or public.is_household_member(household_id));

-- Price entries: readable/writable by authenticated users (shared price history)
create policy "price_entries read" on public.price_entries for select using (auth.role() = 'authenticated');
create policy "price_entries insert" on public.price_entries for insert with check (auth.role() = 'authenticated');

-- Lists: household members, group members, or the individual owner
create policy "lists read" on public.lists for select
  using (
    (household_id is not null and public.is_household_member(household_id))
    or (group_id is not null and public.is_group_member(group_id))
    or (owner_id is not null and owner_id = auth.uid())
  );
create policy "lists write" on public.lists for all
  using (
    (household_id is not null and public.is_household_member(household_id))
    or (group_id is not null and public.is_group_contributor(group_id))
    or (owner_id is not null and owner_id = auth.uid())
  )
  with check (
    (household_id is not null and public.is_household_member(household_id))
    or (group_id is not null and public.is_group_contributor(group_id))
    or (owner_id is not null and owner_id = auth.uid())
  );

-- List items: follow the parent list's access
create policy "list_items read" on public.list_items for select
  using (
    exists (
      select 1 from public.lists l where l.id = list_items.list_id and (
        (l.household_id is not null and public.is_household_member(l.household_id))
        or (l.group_id is not null and public.is_group_member(l.group_id))
        or (l.owner_id is not null and l.owner_id = auth.uid())
      )
    )
  );
create policy "list_items write" on public.list_items for all
  using (
    exists (
      select 1 from public.lists l where l.id = list_items.list_id and (
        (l.household_id is not null and public.is_household_member(l.household_id))
        or (l.group_id is not null and public.is_group_contributor(l.group_id))
        or (l.owner_id is not null and l.owner_id = auth.uid())
      )
    )
  )
  with check (
    exists (
      select 1 from public.lists l where l.id = list_items.list_id and (
        (l.household_id is not null and public.is_household_member(l.household_id))
        or (l.group_id is not null and public.is_group_contributor(l.group_id))
        or (l.owner_id is not null and l.owner_id = auth.uid())
      )
    )
  );

-- Recipes
create policy "recipes read" on public.recipes for select
  using (
    (household_id is not null and public.is_household_member(household_id))
    or (owner_id is not null and owner_id = auth.uid())
  );
create policy "recipes write" on public.recipes for all
  using (
    (household_id is not null and public.is_household_member(household_id))
    or (owner_id is not null and owner_id = auth.uid())
  )
  with check (
    (household_id is not null and public.is_household_member(household_id))
    or (owner_id is not null and owner_id = auth.uid())
  );

create policy "recipe_ingredients read" on public.recipe_ingredients for select
  using (
    exists (
      select 1 from public.recipes r where r.id = recipe_ingredients.recipe_id and (
        (r.household_id is not null and public.is_household_member(r.household_id))
        or (r.owner_id is not null and r.owner_id = auth.uid())
      )
    )
  );
create policy "recipe_ingredients write" on public.recipe_ingredients for all
  using (
    exists (
      select 1 from public.recipes r where r.id = recipe_ingredients.recipe_id and (
        (r.household_id is not null and public.is_household_member(r.household_id))
        or (r.owner_id is not null and r.owner_id = auth.uid())
      )
    )
  )
  with check (
    exists (
      select 1 from public.recipes r where r.id = recipe_ingredients.recipe_id and (
        (r.household_id is not null and public.is_household_member(r.household_id))
        or (r.owner_id is not null and r.owner_id = auth.uid())
      )
    )
  );

-- Auto-create a profile row when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
