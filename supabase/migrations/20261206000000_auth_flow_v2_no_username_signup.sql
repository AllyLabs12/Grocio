-- Auth flow v2 (Create Account / Login / Forgot Password redesign).
--
-- The public Create Account form no longer collects a username — it's Full
-- Name, Country, Mobile Number, Email, Password, Confirm Password (see
-- AuthScreen.js). Login is Email + Password only, no username fallback.
--
-- `username` stays exactly as it already was in the schema: nullable,
-- case-insensitively unique only where not null (migration
-- 20261204030000). Nothing here drops or renames it, because:
--   - every pre-existing account still has one and still logs in fine via
--     Supabase Auth's own email+password (username was only ever a lookup
--     convenience on top of that, via email_for_username);
--   - the Admin Portal's "create account outright" tool (admin-create-user
--     Edge Function) still collects one, which is an internal staff
--     feature this spec doesn't touch;
--   - several screens already read `display_name || username` as a
--     display fallback, so leaving the column populated for legacy rows
--     is strictly safer than trying to backfill/rename it here.
-- New signups from here on simply never populate it (nullif(...,'') below
-- already handles an absent username the same way it always did).
--
-- What actually changes:
--   1. handle_new_user() also seeds phone/country from signUp()'s metadata,
--      so Country + Mobile Number are captured once, at Create Account,
--      instead of needing a separate Profile-screen visit afterwards.
--   2. last_login_at is added so the profile model matches what the spec
--      asks for; stamped by the client right after a successful sign-in
--      (self-service column, same pattern as display_name/phone/country).

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, display_name, username, email, phone, country)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    nullif(lower(new.raw_user_meta_data->>'username'), ''),
    new.email,
    nullif(new.raw_user_meta_data->>'phone', ''),
    nullif(upper(new.raw_user_meta_data->>'country'), '')
  );
  return new;
end;
$$;

alter function public.handle_new_user() set search_path = public, pg_temp;

-- last_login_at: Supabase's own auth.users.last_sign_in_at already tracks
-- this server-side, but it isn't reachable from the client via PostgREST,
-- so this is a client-stamped mirror (set right after sign-in succeeds)
-- rather than a second source of truth maintained independently.
alter table public.profiles add column if not exists last_login_at timestamptz;
grant update (last_login_at) on public.profiles to authenticated;

-- Deliberately no NOT NULL / format constraint added on phone or country
-- here, even though the Create Account form now requires both: a DB-level
-- NOT NULL would need a backfill value for every existing account that
-- predates this change, which doesn't have a sensible default. "Required"
-- is enforced in the UI; the existing loose format checks from migration
-- 20261204050000 (phone ~ '^\+[0-9][0-9 ]{5,19}$', country ~ '^[A-Z]{2}$')
-- still apply to whatever value is actually saved, same as before.

-- Note (can't be done in SQL, needs the Supabase Dashboard — see
-- product-plan.md "Manual Supabase Dashboard steps outstanding"):
--   - Authentication → Settings → "Confirm email" must be ON for the
--     "can't log in until the email is verified" gate to actually be
--     enforced; signInWithPassword already errors for an unconfirmed user
--     once this is on, so nothing else to do on the app side.
--   - Authentication → Rate Limits already throttles password sign-in
--     attempts per IP by default; worth a look to confirm the current
--     threshold still makes sense rather than treating it as unconfigured.
