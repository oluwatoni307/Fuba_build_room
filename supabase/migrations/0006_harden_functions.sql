-- Hardens Build Room functions flagged by Supabase Security Advisor:
-- 1. Pin search_path = public on the 6 functions that did not set it (lint 0011).
-- 2. Revoke direct RPC execute from authenticated on the 5 trigger-only SECURITY DEFINER
--    functions (lint 0029). Postgres triggers still invoke them normally.
-- change_sprint_stage, my_team_id, team_can_edit and team_can_start remain executable
-- because RPC/RLS policies call them directly.

alter function public.set_updated_at() set search_path = public;
alter function public.is_organiser() set search_path = public;
alter function public.stage_change_is_allowed() set search_path = public;
alter function public.guard_sprint() set search_path = public;
alter function public.guard_label() set search_path = public;
alter function public.save_sprint_setup(uuid, jsonb) set search_path = public;

revoke execute on function public.check_sprint_items() from authenticated;
revoke execute on function public.guard_answer() from authenticated;
revoke execute on function public.guard_item_points() from authenticated;
revoke execute on function public.guard_mark() from authenticated;
revoke execute on function public.guard_submission() from authenticated;
