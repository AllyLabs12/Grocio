-- Profile screen additions: a contact number (for WhatsApp/SMS use later),
-- a country (so a future monthly/usage report can bucket by local time
-- zone), and a currency (so prices entered later can be recorded in the
-- person's own currency rather than assuming one global currency).
-- Loosely validated — this is self-reported contact/locale info, not
-- something to hard-fail signup over.
alter table public.profiles
  add column if not exists phone text,
  add column if not exists country text,
  add column if not exists currency text;

alter table public.profiles
  add constraint profiles_phone_format check (phone is null or phone ~ '^\+[0-9][0-9 ]{5,19}$'),
  add constraint profiles_country_format check (country is null or country ~ '^[A-Z]{2}$'),
  add constraint profiles_currency_format check (currency is null or currency ~ '^[A-Z]{3}$');

-- Same column-level-grant pattern as display_name/default_household_id:
-- self-service editable, without reopening update access to the locked
-- username/email/disabled columns.
grant update (phone, country, currency) on public.profiles to authenticated;
