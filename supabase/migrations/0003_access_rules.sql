-- Every table starts with no access. Access is added one rule at a time.
-- Nobody gets DELETE, except organisers on setup content of a draft sprint.

alter table teams enable row level security;
alter table sprints enable row level security;
alter table materials enable row level security;
alter table questions enable row level security;
alter table video_items enable row level security;
alter table submissions enable row level security;
alter table answers enable row level security;
alter table marks enable row level security;

revoke all on all tables in schema public from anon, authenticated;
-- Tables made later start with no access too (Supabase would otherwise grant it).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, public;
grant select, insert, update on teams, sprints, materials, questions, video_items, submissions, answers, marks to authenticated;
grant delete on materials, questions, video_items to authenticated;

-- Organisers can read and change everything (rows of a published mark are frozen by guard_mark).
do $$
declare t text;
begin
  foreach t in array array['teams','sprints','materials','questions','video_items','submissions','answers','marks'] loop
    execute format('create policy organiser_select on %I for select to authenticated using (is_organiser())', t);
    execute format('create policy organiser_insert on %I for insert to authenticated with check (is_organiser())', t);
    execute format('create policy organiser_update on %I for update to authenticated using (is_organiser()) with check (is_organiser())', t);
  end loop;
  foreach t in array array['materials','questions','video_items'] loop
    execute format($f$create policy organiser_delete on %I for delete to authenticated
      using (is_organiser() and exists (select 1 from sprints where sprints.id = sprint_id and sprints.stage = 'draft'))$f$, t);
  end loop;
end $$;

-- Rule 5: a team edits only while the sprint is open (or reopened for that team).
create function team_can_start(p_sprint_id uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from sprints p
    where p.id = p_sprint_id and p.archived_at is null and p.stage = 'open'
      and (now() <= p.due_on or p.late_rule <> 'locked'))
$$;

create function team_can_edit(p_submission_id uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from submissions s join sprints p on p.id = s.sprint_id
    where s.id = p_submission_id and s.team_id = my_team_id() and p.archived_at is null
      and ((s.reopened and p.stage in ('open', 'marking'))
        or (p.stage = 'open' and (now() <= p.due_on or p.late_rule <> 'locked'))))
$$;

create policy team_reads_own_row on teams for select to authenticated using (user_id = auth.uid());

create policy team_reads_visible_sprints on sprints for select to authenticated
  using (my_team_id() is not null and stage <> 'draft' and archived_at is null);

create policy team_reads_materials on materials for select to authenticated
  using (exists (select 1 from sprints where sprints.id = sprint_id));
create policy team_reads_questions on questions for select to authenticated
  using (exists (select 1 from sprints where sprints.id = sprint_id));
create policy team_reads_video_items on video_items for select to authenticated
  using (exists (select 1 from sprints where sprints.id = sprint_id));

create policy team_reads_own_submission on submissions for select to authenticated
  using (team_id = my_team_id());
create policy team_starts_own_submission on submissions for insert to authenticated
  with check (team_id = my_team_id() and team_can_start(sprint_id));
create policy team_edits_own_submission on submissions for update to authenticated
  using (team_can_edit(id)) with check (team_id = my_team_id());

create policy team_reads_own_answers on answers for select to authenticated
  using (exists (select 1 from submissions s where s.id = submission_id and s.team_id = my_team_id()));
create policy team_writes_own_answers on answers for insert to authenticated
  with check (team_can_edit(submission_id));
create policy team_edits_own_answers on answers for update to authenticated
  using (team_can_edit(submission_id)) with check (team_can_edit(submission_id));

-- Rule: a team reads its own marks only after the sprint is published.
create policy team_reads_own_published_marks on marks for select to authenticated
  using (team_id = my_team_id() and published);

-- The leaderboard shows only name, rank and total. It counts published sprints
-- only. A team with no mark for an item scores 0 on it, and a sprint score
-- never goes below 0 after a late penalty. Teams are ranked on the total as shown (2 decimals),
-- so two teams that show the same total always share a rank. Teams read this view
-- and never the marks of other teams. (Same formula as rules/scoring.ts.)
create view leaderboard as
with per_sprint as (
  select t.id as team_id, p.activity_weight, p.video_weight, p.late_penalty, p.late_rule,
    coalesce((select sum(m.points) from marks m join questions q on q.id = m.question_id
              where m.team_id = t.id and q.sprint_id = p.id and m.published), 0) as activity,
    coalesce((select sum(m.points) from marks m join video_items v on v.id = m.video_item_id
              where m.team_id = t.id and v.sprint_id = p.id and m.published), 0) as video,
    exists (select 1 from submissions s where s.team_id = t.id and s.sprint_id = p.id and s.marked_late) as is_late
  from teams t cross join sprints p
  where p.stage = 'published'
), scored as (
  select team_id,
    greatest(0, (activity_weight * activity + video_weight * video) / (activity_weight + video_weight)
      - case when is_late and late_rule = 'accepted_with_penalty' then late_penalty else 0 end) as sprint_score
  from per_sprint
), totals as (
  select team_id, avg(sprint_score) as total from scored group by team_id
)
select t.name as team_name, (rank() over (order by round(totals.total, 2) desc))::int as rank, round(totals.total, 2) as total
from totals join teams t on t.id = totals.team_id
where my_team_id() is not null or is_organiser();  -- a signed-in stranger with no team sees nothing

grant select on leaderboard to authenticated;

-- Only signed-in people may call the database functions.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
