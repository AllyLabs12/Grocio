-- App feedback: burger menu -> "Feedback" -> a plain text box + submit,
-- visible to admins/moderators under the Admin Portal (who submitted it
-- and when). Deliberately minimal — no categories, no status workflow,
-- just a message log staff can read.

create table public.feedback (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

create index on public.feedback (created_at desc);

alter table public.feedback enable row level security;

-- Anyone signed in can submit feedback, always as themselves.
create policy "feedback insert" on public.feedback for insert
  with check (user_id = auth.uid());

-- A person can see their own submissions; staff (admin/moderator) can see
-- everyone's, same pattern as membership_requests above.
create policy "feedback read" on public.feedback for select
  using (user_id = auth.uid() or public.is_staff());
