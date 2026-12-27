-- Organiser's private notes about a team (Team detail page). A separate table,
-- because a team can read its own row in `teams`, and these must stay hidden.
-- Nothing is deleted: notes are edited, not erased.

create table team_notes (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams (id),
  note text not null check (length(note) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger team_notes_updated_at before update on team_notes for each row execute function set_updated_at();

alter table team_notes enable row level security;
revoke all on team_notes from anon, authenticated;
grant select, insert, update on team_notes to authenticated;

create policy organiser_select on team_notes for select to authenticated using (is_organiser());
create policy organiser_insert on team_notes for insert to authenticated with check (is_organiser());
create policy organiser_update on team_notes for update to authenticated using (is_organiser()) with check (is_organiser());
