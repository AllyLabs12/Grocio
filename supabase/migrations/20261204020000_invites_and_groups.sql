-- Invite-based joining for households and groups, plus tightened membership
-- RLS so joining someone else's household/group requires a valid invite
-- code (redeemed through a security-definer RPC) rather than any member
-- being able to insert/update/delete arbitrary membership rows.

alter table public.households add column invite_code text unique;
alter table public.groups add column invite_code text unique;

-- ---------- Households: tighten household_members policies ----------

drop policy "household_members manage" on public.household_members;
drop policy "household_members bootstrap insert" on public.household_members;

-- Only allow a user to self-insert as the very first member of a brand new
-- household (the normal solo-household bootstrap path). Joining a household
-- that already has members must go through join_household_via_code below.
create policy "household_members bootstrap insert" on public.household_members for insert
  with check (
    user_id = auth.uid()
    and not exists (
      select 1 from public.household_members hm2 where hm2.household_id = household_members.household_id
    )
  );

-- Any member can leave (delete their own row).
create policy "household_members self leave" on public.household_members for delete
  using (user_id = auth.uid());

-- An owner can manage (update roles / remove) any member of their household.
create policy "household_members owner manage" on public.household_members for update
  using (
    exists (
      select 1 from public.household_members hm
      where hm.household_id = household_members.household_id and hm.user_id = auth.uid() and hm.role = 'owner'
    )
  )
  with check (
    exists (
      select 1 from public.household_members hm
      where hm.household_id = household_members.household_id and hm.user_id = auth.uid() and hm.role = 'owner'
    )
  );

create policy "household_members owner remove" on public.household_members for delete
  using (
    exists (
      select 1 from public.household_members hm
      where hm.household_id = household_members.household_id and hm.user_id = auth.uid() and hm.role = 'owner'
    )
  );

-- ---------- Groups: tighten group_members policies ----------

drop policy "group_members manage" on public.group_members;
drop policy "group_members bootstrap insert" on public.group_members;

create policy "group_members bootstrap insert" on public.group_members for insert
  with check (
    user_id = auth.uid()
    and not exists (
      select 1 from public.group_members gm2 where gm2.group_id = group_members.group_id
    )
  );

create policy "group_members self leave" on public.group_members for delete
  using (user_id = auth.uid());

-- The group's creator can manage (update roles / remove) any member.
create policy "group_members creator manage" on public.group_members for update
  using (exists (select 1 from public.groups g where g.id = group_members.group_id and g.created_by = auth.uid()))
  with check (exists (select 1 from public.groups g where g.id = group_members.group_id and g.created_by = auth.uid()));

create policy "group_members creator remove" on public.group_members for delete
  using (exists (select 1 from public.groups g where g.id = group_members.group_id and g.created_by = auth.uid()));

-- ---------- Invite-code lookup + redemption (security definer: bypass the
-- member-only SELECT policies just enough to resolve a code to a name/id,
-- and to perform the membership insert itself). ----------

create or replace function public.household_name_for_invite_code(code text)
returns text language sql security definer stable as $$
  select name from public.households where invite_code = code;
$$;

create or replace function public.join_household_via_code(code text)
returns uuid language plpgsql security definer as $$
declare
  hh_id uuid;
begin
  select id into hh_id from public.households where invite_code = code;
  if hh_id is null then
    raise exception 'No household found with that invite code.';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (hh_id, auth.uid(), 'member')
  on conflict (household_id, user_id) do nothing;

  return hh_id;
end;
$$;

create or replace function public.group_name_for_invite_code(code text)
returns text language sql security definer stable as $$
  select name from public.groups where invite_code = code;
$$;

create or replace function public.join_group_via_code(code text)
returns uuid language plpgsql security definer as $$
declare
  grp_id uuid;
begin
  select id into grp_id from public.groups where invite_code = code;
  if grp_id is null then
    raise exception 'No group found with that invite code.';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (grp_id, auth.uid(), 'contributor')
  on conflict (group_id, user_id) do nothing;

  return grp_id;
end;
$$;
