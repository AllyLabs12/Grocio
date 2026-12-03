-- Fix: creating a household (or group) and immediately reading it back via
-- .insert().select() was blocked by RLS — the "can read" policy only allowed
-- existing members, but the membership row doesn't exist until the *next*
-- step of the bootstrap flow. Classic chicken-and-egg. This let the insert
-- succeed while the select-back silently failed, leaving the client stuck
-- (ensureDefaultHousehold in src/lib/data.js threw, caught by a bare
-- console.error, so the UI hung on "Setting up your household…" forever).
--
-- Fix: also allow the creator to read a household/group they just created,
-- even before they're formally a member.

drop policy "households member read" on public.households;
create policy "households member read" on public.households for select
  using (public.is_household_member(id) or created_by = auth.uid());

drop policy "groups member read" on public.groups;
create policy "groups member read" on public.groups for select
  using (public.is_group_member(id) or created_by = auth.uid());
