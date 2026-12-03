-- Security hardening flagged by the Supabase linter after adding the
-- invite-code RPCs: pin search_path on every SECURITY DEFINER function (so a
-- hostile search_path can't redirect an unqualified identifier), and remove
-- the default anon/public EXECUTE grant from the ones meant to be called
-- only by a signed-in user.

alter function public.is_household_member(uuid) set search_path = public, pg_temp;
alter function public.is_group_member(uuid) set search_path = public, pg_temp;
alter function public.is_group_contributor(uuid) set search_path = public, pg_temp;
alter function public.handle_new_user() set search_path = public, pg_temp;
alter function public.household_id_for_share_code(text) set search_path = public, pg_temp;
alter function public.household_name_for_share_code(text) set search_path = public, pg_temp;
alter function public.shared_items_for_code(text) set search_path = public, pg_temp;
alter function public.shared_item_overrides_for_code(text) set search_path = public, pg_temp;
alter function public.shared_categories_for_code(text) set search_path = public, pg_temp;
alter function public.household_name_for_invite_code(text) set search_path = public, pg_temp;
alter function public.join_household_via_code(text) set search_path = public, pg_temp;
alter function public.group_name_for_invite_code(text) set search_path = public, pg_temp;
alter function public.join_group_via_code(text) set search_path = public, pg_temp;

-- These are only ever called directly by a signed-in client (not used inside
-- another policy's USING/CHECK clause), so drop the anon/public grant and
-- keep them authenticated-only.
revoke execute on function public.household_id_for_share_code(text) from public;
revoke execute on function public.household_name_for_share_code(text) from public;
revoke execute on function public.shared_items_for_code(text) from public;
revoke execute on function public.shared_item_overrides_for_code(text) from public;
revoke execute on function public.shared_categories_for_code(text) from public;
revoke execute on function public.household_name_for_invite_code(text) from public;
revoke execute on function public.join_household_via_code(text) from public;
revoke execute on function public.group_name_for_invite_code(text) from public;
revoke execute on function public.join_group_via_code(text) from public;

grant execute on function public.household_id_for_share_code(text) to authenticated;
grant execute on function public.household_name_for_share_code(text) to authenticated;
grant execute on function public.shared_items_for_code(text) to authenticated;
grant execute on function public.shared_item_overrides_for_code(text) to authenticated;
grant execute on function public.shared_categories_for_code(text) to authenticated;
grant execute on function public.household_name_for_invite_code(text) to authenticated;
grant execute on function public.join_household_via_code(text) to authenticated;
grant execute on function public.group_name_for_invite_code(text) to authenticated;
grant execute on function public.join_group_via_code(text) to authenticated;
