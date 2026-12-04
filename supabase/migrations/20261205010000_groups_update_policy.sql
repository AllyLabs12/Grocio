-- Bug fix: public.groups was enabled for RLS but only ever got a SELECT
-- policy ("groups member read") and an INSERT policy ("groups create") —
-- unlike public.households, which has had a matching
-- "households member update" policy since 20261203170100. With no
-- UPDATE policy at all, Postgres silently denies every update (0 rows
-- affected, no error raised to the client), which is why
-- getOrCreateGroupInviteCode()/regenerateGroupInviteCode() (data.js) have
-- never actually been able to persist a group's invite_code — every
-- group in the table has invite_code = null, so every join/preview
-- attempt fails with "No group found with that invite code," whether the
-- code came from a shared WhatsApp link or was typed in by hand.
create policy "groups member update" on public.groups for update
  using (public.is_group_member(id))
  with check (public.is_group_member(id));
