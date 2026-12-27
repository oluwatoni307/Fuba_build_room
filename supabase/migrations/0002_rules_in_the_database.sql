-- Checks the database itself enforces, so no page bug can skip them.

create function is_organiser() returns boolean language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'organiser'
$$;

create function my_team_id() returns uuid language sql stable security definer set search_path = public as $$
  select id from teams where user_id = auth.uid()
$$;

-- Stage changes and publishing only happen in change_sprint_stage (below).
create function stage_change_is_allowed() returns boolean language sql stable as $$
  select coalesce(current_setting('app.allow_stage_change', true), '') = 'on'
$$;

create function guard_sprint() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' and new.stage <> 'draft' and not stage_change_is_allowed() then
    raise exception 'A new sprint must start as a draft.';
  end if;
  if tg_op = 'UPDATE' and new.stage <> old.stage and not stage_change_is_allowed() then
    raise exception 'The stage of a sprint can only be changed with change_sprint_stage.';
  end if;
  -- Published scores are final. Weights and late rules feed the scores, so nothing but archiving may change.
  if tg_op = 'UPDATE' and old.stage = 'published'
     and (new.number, new.name, new.opens_on, new.due_on, new.scoring_on, new.activity_weight, new.video_weight,
          new.late_rule, new.late_penalty, new.video_brief, new.stage)
         is distinct from
         (old.number, old.name, old.opens_on, old.due_on, old.scoring_on, old.activity_weight, old.video_weight,
          old.late_rule, old.late_penalty, old.video_brief, old.stage) then
    raise exception 'A published sprint cannot be changed. Its scores are final.';
  end if;
  return new;
end $$;
create trigger sprints_guard before insert or update on sprints for each row execute function guard_sprint();

-- Rule 4: labels cannot change once teams have started answering.
create function guard_label() returns trigger language plpgsql as $$
begin
  if new.label <> old.label and exists (select 1 from submissions where sprint_id = new.sprint_id) then
    raise exception 'The label % cannot change because teams have already started this sprint.', old.label;
  end if;
  return new;
end $$;
create trigger questions_label before update on questions for each row execute function guard_label();
create trigger video_items_label before update on video_items for each row execute function guard_label();

-- Once a sprint is open, each half must still add up to 100 after any edit. The check is
-- deferred to the end of the transaction, so several edits can be made together.
create function check_sprint_items() returns trigger language plpgsql security definer set search_path = public as $$
declare
  the_sprint uuid := coalesce(new.sprint_id, old.sprint_id);
  the_stage sprint_stage;
  question_points int;
  video_points int;
begin
  select stage into the_stage from sprints where id = the_sprint;
  if the_stage is null or the_stage = 'draft' then
    return null;
  end if;
  if the_stage = 'published' then
    raise exception 'A published sprint cannot be changed. Its scores are final.';
  end if;
  select coalesce(sum(points), 0) into question_points from questions where sprint_id = the_sprint;
  select coalesce(sum(points), 0) into video_points from video_items where sprint_id = the_sprint;
  if question_points <> 100 then
    raise exception 'Questions add up to % points. They must add up to 100.', question_points;
  end if;
  if video_points <> 100 then
    raise exception 'Video items add up to % points. They must add up to 100.', video_points;
  end if;
  return null;
end $$;
create constraint trigger questions_totals after insert or update or delete on questions
  deferrable initially deferred for each row execute function check_sprint_items();
create constraint trigger video_items_totals after insert or update or delete on video_items
  deferrable initially deferred for each row execute function check_sprint_items();

-- An item's points cannot drop below a mark that is already given on it.
create function guard_item_points() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.points < old.points and exists (
    select 1 from marks where (question_id = old.id or video_item_id = old.id) and points > new.points) then
    raise exception '% already has a mark above % points. Change that mark first.', old.label, new.points;
  end if;
  return new;
end $$;
create trigger questions_points before update on questions for each row execute function guard_item_points();
create trigger video_items_points before update on video_items for each row execute function guard_item_points();

-- A team may change only its own work fields. The late flag, the sent time and
-- the reopened flag are decided here, never by the team.
create function guard_submission() returns trigger language plpgsql security definer set search_path = public as $$
declare due timestamptz;
begin
  -- Two people on a shared login must never silently overwrite each other.
  if tg_op = 'UPDATE' and new.updated_at is distinct from old.updated_at then
    raise exception 'Someone on your team changed this after you opened it. Reload to see their version.';
  end if;
  if not is_organiser() then
    if tg_op = 'INSERT' then
      new.reopened := false;
      new.archived_at := null;
    else
      new.reopened := old.reopened;
      new.archived_at := old.archived_at;
      new.team_id := old.team_id;
      new.sprint_id := old.sprint_id;
    end if;
    select due_on into due from sprints where id = new.sprint_id;
    if new.state = 'sent' then
      new.sent_at := now();
      -- Work the organiser reopened is not judged against the original deadline.
      if tg_op = 'UPDATE' and old.reopened then
        new.marked_late := old.marked_late;
      else
        new.marked_late := now() > due;
      end if;
    else
      new.sent_at := null;
      new.marked_late := false;
    end if;
  end if;
  return new;
end $$;
create trigger submissions_guard before insert or update on submissions for each row execute function guard_submission();

create function guard_answer() returns trigger language plpgsql security definer set search_path = public as $$
declare
  question_sprint uuid;
  kind answer_type;
begin
  select sprint_id, answer_type into question_sprint, kind from questions where id = new.question_id;
  if question_sprint is distinct from (select sprint_id from submissions where id = new.submission_id) then
    raise exception 'That question does not belong to the sprint of this submission.';
  end if;
  if (kind = 'file' and (new.text_answer is not null or new.link is not null))
     or (kind = 'link' and (new.text_answer is not null or new.file_path is not null))
     or (kind in ('short', 'long', 'list') and (new.file_path is not null or new.link is not null)) then
    raise exception 'This question takes a % answer. Fill in only that kind of answer.', kind;
  end if;
  if tg_op = 'UPDATE' and new.updated_at is distinct from old.updated_at then
    raise exception 'Someone on your team changed this answer after you opened it. Reload to see their version.';
  end if;
  return new;
end $$;
create trigger answers_guard before insert or update on answers for each row execute function guard_answer();

-- Rule 3: a mark cannot be higher than the item's points. Published marks are frozen.
create function guard_mark() returns trigger language plpgsql security definer set search_path = public as $$
declare maximum int;
begin
  select coalesce(
    (select points from questions where id = new.question_id),
    (select points from video_items where id = new.video_item_id)) into maximum;
  if new.points > maximum then
    raise exception 'A mark of % is above the maximum of % points for this item.', new.points, maximum;
  end if;
  if tg_op = 'INSERT' and new.published and not stage_change_is_allowed() then
    raise exception 'Marks are only published by publishing the sprint.';
  end if;
  if tg_op = 'UPDATE' then
    if old.published and not stage_change_is_allowed() then
      raise exception 'Published marks cannot be edited.';
    end if;
    if new.published <> old.published and not stage_change_is_allowed() then
      raise exception 'Marks are only published by publishing the sprint.';
    end if;
  end if;
  -- A published sprint is closed: a new mark would stay hidden and uncounted.
  if (select stage from sprints where id = coalesce(
        (select sprint_id from questions where id = new.question_id),
        (select sprint_id from video_items where id = new.video_item_id))) = 'published'
     and not stage_change_is_allowed() then
    raise exception 'This sprint is published. Its marks can no longer be changed.';
  end if;
  return new;
end $$;
create trigger marks_guard before insert or update on marks for each row execute function guard_mark();

-- The one place stage moves are written down. Publishing makes every mark of
-- the sprint visible in the same transaction: all or nothing.
create function change_sprint_stage(p_sprint_id uuid, p_new_stage sprint_stage) returns void
language plpgsql security definer set search_path = public as $$
declare
  current_sprint sprints;
  question_points int;
  video_points int;
begin
  if not is_organiser() then
    raise exception 'Only organisers can change the stage of a sprint.';
  end if;
  select * into current_sprint from sprints where id = p_sprint_id for update;
  if not found then
    raise exception 'That sprint does not exist.';
  end if;
  if not ((current_sprint.stage = 'draft' and p_new_stage = 'open')
       or (current_sprint.stage = 'open' and p_new_stage = 'marking')
       or (current_sprint.stage = 'marking' and p_new_stage = 'published')) then
    raise exception 'A sprint cannot move from % to %.', current_sprint.stage, p_new_stage;
  end if;
  if p_new_stage = 'open' then
    select coalesce(sum(points), 0) into question_points from questions where sprint_id = p_sprint_id;
    select coalesce(sum(points), 0) into video_points from video_items where sprint_id = p_sprint_id;
    if question_points <> 100 then
      raise exception 'Questions add up to % points. They must add up to 100.', question_points;
    end if;
    if video_points <> 100 then
      raise exception 'Video items add up to % points. They must add up to 100.', video_points;
    end if;
  end if;
  perform set_config('app.allow_stage_change', 'on', true);
  if p_new_stage = 'published' then
    update marks set published = true
    where not published
      and (question_id in (select id from questions where sprint_id = p_sprint_id)
        or video_item_id in (select id from video_items where sprint_id = p_sprint_id));
  end if;
  update sprints set stage = p_new_stage where id = p_sprint_id;
  perform set_config('app.allow_stage_change', 'off', true);
end $$;
