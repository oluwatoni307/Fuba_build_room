-- Saves a whole sprint (settings, questions, video items, materials) in one transaction,
-- so a failed save can never leave a half-saved sprint. It runs as the caller,
-- so the access rules still decide who may do what.

create function save_sprint_setup(p_sprint_id uuid, p_setup jsonb) returns void language plpgsql as $$
declare
  current_stage sprint_stage;
  removed int;
begin
  select stage into current_stage from sprints where id = p_sprint_id;

  insert into sprints (id, number, name, opens_on, due_on, scoring_on, activity_weight, video_weight, late_rule, late_penalty, video_brief)
  values (p_sprint_id, (p_setup->>'number')::int, p_setup->>'name', (p_setup->>'opensOn')::timestamptz, (p_setup->>'dueOn')::timestamptz,
    nullif(p_setup->>'scoringOn', '')::timestamptz, (p_setup->>'activityWeight')::numeric, (p_setup->>'videoWeight')::numeric,
    (p_setup->>'lateRule')::late_rule, (p_setup->>'latePenalty')::numeric, coalesce(p_setup->>'videoBrief', ''))
  on conflict (id) do update set number = excluded.number, name = excluded.name, opens_on = excluded.opens_on, due_on = excluded.due_on,
    scoring_on = excluded.scoring_on, activity_weight = excluded.activity_weight, video_weight = excluded.video_weight,
    late_rule = excluded.late_rule, late_penalty = excluded.late_penalty, video_brief = excluded.video_brief;

  select (select count(*) from questions where sprint_id = p_sprint_id and id not in (select (i->>'id')::uuid from jsonb_array_elements(p_setup->'questions') i))
       + (select count(*) from video_items where sprint_id = p_sprint_id and id not in (select (i->>'id')::uuid from jsonb_array_elements(p_setup->'videoItems') i))
       + (select count(*) from materials where sprint_id = p_sprint_id and id not in (select (i->>'id')::uuid from jsonb_array_elements(p_setup->'materials') i))
  into removed;
  if coalesce(current_stage, 'draft') <> 'draft' and removed > 0 then
    raise exception 'Questions, video items and materials cannot be removed after the sprint has opened.';
  end if;

  delete from questions where sprint_id = p_sprint_id and id not in (select (i->>'id')::uuid from jsonb_array_elements(p_setup->'questions') i);
  delete from video_items where sprint_id = p_sprint_id and id not in (select (i->>'id')::uuid from jsonb_array_elements(p_setup->'videoItems') i);
  delete from materials where sprint_id = p_sprint_id and id not in (select (i->>'id')::uuid from jsonb_array_elements(p_setup->'materials') i);

  insert into questions (id, sprint_id, label, question_text, answer_type, points, position)
  select (item->>'id')::uuid, p_sprint_id, item->>'label', item->>'text', (item->>'answerType')::answer_type, (item->>'points')::int, position::int
  from jsonb_array_elements(p_setup->'questions') with ordinality as t(item, position)
  on conflict (id) do update set label = excluded.label, question_text = excluded.question_text, answer_type = excluded.answer_type,
    points = excluded.points, position = excluded.position;

  insert into video_items (id, sprint_id, label, what_to_look_for, points)
  select (item->>'id')::uuid, p_sprint_id, item->>'label', item->>'text', (item->>'points')::int
  from jsonb_array_elements(p_setup->'videoItems') as t(item)
  on conflict (id) do update set label = excluded.label, what_to_look_for = excluded.what_to_look_for, points = excluded.points;

  insert into materials (id, sprint_id, title, link)
  select (item->>'id')::uuid, p_sprint_id, item->>'title', item->>'link'
  from jsonb_array_elements(p_setup->'materials') as t(item)
  on conflict (id) do update set title = excluded.title, link = excluded.link;
end $$;

revoke execute on function save_sprint_setup(uuid, jsonb) from public, anon;
grant execute on function save_sprint_setup(uuid, jsonb) to authenticated;
