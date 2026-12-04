-- Username/password auth, staff roles (admin/moderator), and moderator-
-- approved household/group membership.
--
-- Summary of the behavior change:
--  * Email OTP (code or magic link) is now used ONLY for password reset /
--    account recovery — the day-to-day sign-in is username + password,
--    which browsers can offer to save (see AuthScreen.js).
--  * Redeeming a household/group invite code no longer joins immediately —
--    it files a pending row in membership_requests. The household's
--    owner(s)/the group's creator, or any admin/moderator, must approve it
--    before household_members/group_members actually gets a row. This is
--    the "restrict random people from barging in even with a leaked code"
--    control.
--  * user_roles marks a profile as 'admin' or 'moderator'. The Admin Portal
--    (client-side) is gated on having a row here; admins can additionally
--    create/delete accounts (via two Edge Functions, since those need the
--    service role) and grant/revoke roles; moderators can review and
--    decide pending membership requests and browse the user list.

-- ============ PROFILES: username, cached email, disabled flag ============

alter table public.profiles add column username text;
alter table public.profiles add column email text;
alter table public.profiles add column disabled boolean not null default false;

alter table public.profiles
  add constraint profiles_username_format
  check (username is null or username ~ '^[a-z0-9_]{3,20}$');

-- Case-insensitive uniqueness; a partial index (username is not null) means
-- the many legacy profiles that predate usernames (created via the old
-- email-only flow) can all keep a null username without colliding.
create unique index profiles_username_unique on public.profiles (lower(username)) where username is not null;

-- Backfill email for existing profiles (new ones get it from the trigger
-- below). auth.users is readable here because migrations run as the table
-- owner, not as a request-scoped role.
update public.profiles p set email = u.email from auth.users u where p.id = u.id and p.email is null;

-- A user can still update their own display name / default household
-- directly; username, email and disabled are no longer open to direct
-- client writes — username is set once at signup (via the trigger below,
-- which runs as the function owner and so isn't subject to this grant),
-- email is just a cache of the auth record, and disabled is an
-- admin-only switch (admin_set_disabled below). Supabase's default
-- project setup grants authenticated broad table privileges, so this has
-- to be an explicit revoke-then-grant to actually narrow it.
revoke update on public.profiles from authenticated;
grant update (display_name, default_household_id) on public.profiles to authenticated;

-- Update the signup trigger to also capture username (from signUp's
-- options.data) and cache the email.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, display_name, username, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    nullif(lower(new.raw_user_meta_data->>'username'), ''),
    new.email
  );
  return new;
end;
$$;

-- Resolves a username to the email Supabase Auth needs for
-- signInWithPassword. Must be callable by a signed-out client (that's the
-- whole point of logging in), so it's granted to anon too; it only ever
-- returns an email that's already public knowledge to whoever already
-- knows the matching username, and nothing for a disabled account.
create or replace function public.email_for_username(uname text)
returns text language sql security definer stable as $$
  select email from public.profiles
  where lower(username) = lower(uname) and coalesce(disabled, false) = false;
$$;

alter function public.email_for_username(text) set search_path = public, pg_temp;
revoke execute on function public.email_for_username(text) from public;
grant execute on function public.email_for_username(text) to anon, authenticated;

-- ============ STAFF ROLES (admin / moderator) ============

create table public.user_roles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null check (role in ('admin', 'moderator')),
  granted_by uuid references public.profiles(id),
  granted_at timestamptz not null default now()
);

create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean language sql security definer stable as $$
  select exists (select 1 from public.user_roles where user_id = uid and role = 'admin');
$$;

create or replace function public.is_staff(uid uuid default auth.uid())
returns boolean language sql security definer stable as $$
  select exists (select 1 from public.user_roles where user_id = uid and role in ('admin', 'moderator'));
$$;

alter table public.user_roles enable row level security;

-- Everyone can see their own role (so the client can decide whether to show
-- the Admin Portal entry at all); staff can see everyone's, to list who
-- already has a role in the Admin Portal.
create policy "user_roles self or staff read" on public.user_roles for select
  using (user_id = auth.uid() or public.is_staff());

-- Only an admin grants/revokes roles — moderators can use the portal but
-- can't promote themselves or anyone else.
create policy "user_roles admin manage" on public.user_roles for insert
  with check (public.is_admin());
create policy "user_roles admin update" on public.user_roles for update
  using (public.is_admin()) with check (public.is_admin());
create policy "user_roles admin delete" on public.user_roles for delete
  using (public.is_admin());

-- Staff (admin or moderator) can read every profile, for the Admin
-- Portal's user list / username search.
create policy "profiles staff read" on public.profiles for select
  using (public.is_staff());

-- Admin-only switch for disabling an account (locks it out of household/
-- group data via is_household_member/is_group_member/is_group_contributor
-- below; see their updated definitions).
create or replace function public.admin_set_disabled(target_user uuid, is_disabled boolean)
returns void language plpgsql security definer as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can do this.';
  end if;
  update public.profiles set disabled = is_disabled where id = target_user;
end;
$$;

alter function public.admin_set_disabled(uuid, boolean) set search_path = public, pg_temp;
revoke execute on function public.admin_set_disabled(uuid, boolean) from public;
grant execute on function public.admin_set_disabled(uuid, boolean) to authenticated;

-- A disabled account loses access to shared data immediately, regardless
-- of which membership rows it still holds.
create or replace function public.is_household_member(hh_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.household_members hm
    join public.profiles p on p.id = hm.user_id
    where hm.household_id = hh_id and hm.user_id = auth.uid() and coalesce(p.disabled, false) = false
  );
$$;

create or replace function public.is_group_member(grp_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.group_members gm
    join public.profiles p on p.id = gm.user_id
    where gm.group_id = grp_id and gm.user_id = auth.uid() and coalesce(p.disabled, false) = false
  );
$$;

create or replace function public.is_group_contributor(grp_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.group_members gm
    join public.profiles p on p.id = gm.user_id
    where gm.group_id = grp_id and gm.user_id = auth.uid() and gm.role = 'contributor' and coalesce(p.disabled, false) = false
  );
$$;

-- ============ MODERATOR-APPROVED MEMBERSHIP ============

create table public.membership_requests (
  id uuid primary key default uuid_generate_v4(),
  household_id uuid references public.households(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  check ((household_id is not null)::int + (group_id is not null)::int = 1)
);

-- At most one *pending* request per person per household/group — they can
-- re-request after a rejection (a new row), but can't queue the same
-- request twice.
create unique index membership_requests_one_pending
  on public.membership_requests (coalesce(household_id, group_id), user_id)
  where status = 'pending';

create index on public.membership_requests (household_id) where household_id is not null;
create index on public.membership_requests (group_id) where group_id is not null;
create index on public.membership_requests (user_id);

alter table public.membership_requests enable row level security;

-- Visible to: the requester, the household's owner(s) / the group's
-- creator, and any staff member (admins/moderators review everything from
-- the Admin Portal regardless of which household/group it's for). No
-- insert/update/delete policy is defined here on purpose — all writes go
-- through the security-definer RPCs below, which apply their own
-- authorization check; direct table writes stay denied by default.
create policy "membership_requests visible" on public.membership_requests for select
  using (
    user_id = auth.uid()
    or (household_id is not null and exists (
      select 1 from public.household_members hm
      where hm.household_id = membership_requests.household_id and hm.user_id = auth.uid() and hm.role = 'owner'
    ))
    or (group_id is not null and exists (
      select 1 from public.groups g where g.id = membership_requests.group_id and g.created_by = auth.uid()
    ))
    or public.is_staff()
  );

-- Redeeming an invite code now queues a request instead of joining
-- outright. Already-a-member and already-pending are both treated as
-- idempotent no-ops rather than errors, so re-entering the same code
-- doesn't confuse anyone.
create or replace function public.join_household_via_code(code text)
returns uuid language plpgsql security definer as $$
declare
  hh_id uuid;
begin
  select id into hh_id from public.households where invite_code = code;
  if hh_id is null then
    raise exception 'No household found with that invite code.';
  end if;

  if exists (select 1 from public.household_members where household_id = hh_id and user_id = auth.uid()) then
    return hh_id;
  end if;

  insert into public.membership_requests (household_id, user_id)
  values (hh_id, auth.uid())
  on conflict (coalesce(household_id, group_id), user_id) where status = 'pending' do nothing;

  return hh_id;
end;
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

  if exists (select 1 from public.group_members where group_id = grp_id and user_id = auth.uid()) then
    return grp_id;
  end if;

  insert into public.membership_requests (group_id, user_id)
  values (grp_id, auth.uid())
  on conflict (coalesce(household_id, group_id), user_id) where status = 'pending' do nothing;

  return grp_id;
end;
$$;

create or replace function public.approve_membership_request(request_id uuid)
returns void language plpgsql security definer as $$
declare
  r record;
  authorized boolean;
begin
  select * into r from public.membership_requests where id = request_id and status = 'pending';
  if not found then
    raise exception 'Request not found or already decided.';
  end if;

  authorized := public.is_staff()
    or (r.household_id is not null and exists (
      select 1 from public.household_members hm
      where hm.household_id = r.household_id and hm.user_id = auth.uid() and hm.role = 'owner'
    ))
    or (r.group_id is not null and exists (
      select 1 from public.groups g where g.id = r.group_id and g.created_by = auth.uid()
    ));
  if not authorized then
    raise exception 'Not authorized to approve this request.';
  end if;

  if r.household_id is not null then
    insert into public.household_members (household_id, user_id, role)
    values (r.household_id, r.user_id, 'member')
    on conflict (household_id, user_id) do nothing;
  else
    insert into public.group_members (group_id, user_id, role)
    values (r.group_id, r.user_id, 'contributor')
    on conflict (group_id, user_id) do nothing;
  end if;

  update public.membership_requests
  set status = 'approved', decided_by = auth.uid(), decided_at = now()
  where id = request_id;
end;
$$;

create or replace function public.reject_membership_request(request_id uuid)
returns void language plpgsql security definer as $$
declare
  r record;
  authorized boolean;
begin
  select * into r from public.membership_requests where id = request_id and status = 'pending';
  if not found then
    raise exception 'Request not found or already decided.';
  end if;

  authorized := public.is_staff()
    or (r.household_id is not null and exists (
      select 1 from public.household_members hm
      where hm.household_id = r.household_id and hm.user_id = auth.uid() and hm.role = 'owner'
    ))
    or (r.group_id is not null and exists (
      select 1 from public.groups g where g.id = r.group_id and g.created_by = auth.uid()
    ));
  if not authorized then
    raise exception 'Not authorized to decide this request.';
  end if;

  update public.membership_requests
  set status = 'rejected', decided_by = auth.uid(), decided_at = now()
  where id = request_id;
end;
$$;

-- ============ SEARCH PATH HARDENING (match 20261204020100's pattern) ============

alter function public.is_admin(uuid) set search_path = public, pg_temp;
alter function public.is_staff(uuid) set search_path = public, pg_temp;
alter function public.is_household_member(uuid) set search_path = public, pg_temp;
alter function public.is_group_member(uuid) set search_path = public, pg_temp;
alter function public.is_group_contributor(uuid) set search_path = public, pg_temp;
alter function public.handle_new_user() set search_path = public, pg_temp;
alter function public.join_household_via_code(text) set search_path = public, pg_temp;
alter function public.join_group_via_code(text) set search_path = public, pg_temp;
alter function public.approve_membership_request(uuid) set search_path = public, pg_temp;
alter function public.reject_membership_request(uuid) set search_path = public, pg_temp;

revoke execute on function public.approve_membership_request(uuid) from public;
revoke execute on function public.reject_membership_request(uuid) from public;
grant execute on function public.approve_membership_request(uuid) to authenticated;
grant execute on function public.reject_membership_request(uuid) to authenticated;
