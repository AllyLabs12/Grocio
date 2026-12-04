-- Bug: a household owner / group creator approving a membership_requests
-- row couldn't see the requester's name. The "profiles shared" policy
-- only grants visibility once both people already share a household/group
-- row — but someone with a *pending* request is, by definition, not a
-- member yet (that's the whole point of moderated membership), so that
-- policy never applied and the embedded `profiles(...)` in
-- fetchPendingRequestsForHousehold / fetchPendingRequestsForGroup came
-- back null, which the UI then rendered as "Someone".
--
-- This adds the one additional case that's missing: an owner/creator can
-- see the profile of anyone with a pending request against something they
-- own, so the request can actually be acted on with a name attached.
-- Postgres OR's multiple permissive SELECT policies together, so this is
-- purely additive — it can't narrow anything the existing policies allow.
create policy "profiles visible to approver of their pending request" on public.profiles for select
  using (
    exists (
      select 1 from public.membership_requests mr
      where mr.user_id = profiles.id
        and mr.status = 'pending'
        and (
          (mr.household_id is not null and exists (
            select 1 from public.household_members hm
            where hm.household_id = mr.household_id and hm.user_id = auth.uid() and hm.role = 'owner'
          ))
          or (mr.group_id is not null and exists (
            select 1 from public.groups g
            where g.id = mr.group_id and g.created_by = auth.uid()
          ))
        )
    )
  );
