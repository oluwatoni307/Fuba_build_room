-- Tests the guard: dummy teams try to reach what they must not, and a full walk-through.
\set ON_ERROR_STOP on
\set org '''00000000-0000-0000-0000-0000000000a0'''
\set ua '''00000000-0000-0000-0000-0000000000a1'''
\set ub '''00000000-0000-0000-0000-0000000000b1'''
\set uc '''00000000-0000-0000-0000-0000000000c1'''
\set ud '''00000000-0000-0000-0000-0000000000d1'''

create schema t;
grant usage on schema t to authenticated;
create function t.ok(p_condition boolean, p_label text) returns void language plpgsql as $$
begin
  if p_condition is not true then raise exception 'FAILED: %', p_label; end if;
  raise notice 'ok   - %', p_label;
end $$;
create function t.count(p_sql text) returns int language plpgsql as $$
declare n int; begin execute 'select count(*) from (' || p_sql || ') x' into n; return n; end $$;
create function t.changes(p_sql text) returns int language plpgsql as $$
declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $$;
create function t.fails(p_sql text, p_label text, p_message text default '') returns void language plpgsql as $$
begin
  begin
    -- Deferred checks (the 100-point total) normally run at the end of the transaction; run them now so this helper can see them.
    execute 'set constraints all immediate';
    execute p_sql;
  exception when others then
    if p_message <> '' and sqlerrm not like '%' || p_message || '%' then
      raise exception 'FAILED: % (wrong message: %)', p_label, sqlerrm; end if;
    raise notice 'ok   - % (%)', p_label, sqlerrm; return;
  end;
  raise exception 'FAILED: % (it was allowed)', p_label;
end $$;
grant execute on all functions in schema t to authenticated;

create function t.login(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case p_who
    when 'org' then '{"sub":"00000000-0000-0000-0000-0000000000a0","app_metadata":{"role":"organiser"}}'
    when 'a'   then '{"sub":"00000000-0000-0000-0000-0000000000a1"}'
    when 'b'   then '{"sub":"00000000-0000-0000-0000-0000000000b1"}'
    when 'c'   then '{"sub":"00000000-0000-0000-0000-0000000000c1"}'
    when 'd'   then '{"sub":"00000000-0000-0000-0000-0000000000d1"}' end, false);
end $$;

insert into auth.users values (:org), (:ua), (:ub), (:uc), (:ud);

-- Setup as organiser
select t.login('org'); set role authenticated;
insert into teams (name, user_id) values ('Team A', :ua), ('Team B', :ub), ('Team C', :uc);
insert into sprints (number, name, opens_on, due_on) values (1, 'Sprint 1', now() - interval '1 day', now() + interval '7 days');
insert into questions (sprint_id, label, question_text, answer_type, points, position)
  select id, l, 'Question ' || l, 'long', p, o from sprints, (values ('Q1',60,1),('Q2',30,2)) v(l,p,o);
insert into video_items (sprint_id, label, what_to_look_for, points) select id, 'V1', 'Clear introduction', 100 from sprints;

select t.fails($$select change_sprint_stage((select id from sprints), 'open')$$,
  'sprint cannot open when questions add up to 90', 'Questions add up to 90 points. They must add up to 100.');
insert into questions (sprint_id, label, question_text, answer_type, points, position)
  select id, 'Q3', 'Question Q3', 'short', 10, 3 from sprints;
select t.fails($$update sprints set stage = 'published'$$, 'stage cannot be changed directly, even by an organiser');
select t.fails($$select change_sprint_stage((select id from sprints), 'marking')$$, 'draft cannot skip to marking', 'cannot move from draft to marking');
select change_sprint_stage((select id from sprints), 'open');
select t.ok((select stage from sprints) = 'open', 'organiser opens the sprint once both halves add up to 100');

-- Team A and Team B
reset role; select t.login('a'); set role authenticated;
select t.ok(t.count('select 1 from sprints') = 1, 'team A sees the open sprint');
select t.ok(t.count('select 1 from teams') = 1, 'team A sees only its own team row');
insert into submissions (team_id, sprint_id, state, reopened, marked_late)
  select my_team_id(), id, 'draft', true, true from sprints;
select t.ok((select reopened from submissions) = false, 'team A cannot set reopened itself');
insert into answers (submission_id, question_id, text_answer)
  select s.id, q.id, 'Our answer' from submissions s, questions q where q.label = 'Q1';
update submissions set state = 'sent', video_link = 'https://example.com/a';
select t.ok((select sent_at is not null and not marked_late from submissions), 'on-time send records the time and is not late');

reset role; select t.login('b'); set role authenticated;
select t.ok(t.count('select 1 from submissions') = 0, 'team B cannot read team A submission');
select t.ok(t.count('select 1 from answers') = 0, 'team B cannot read team A answers');
reset role; select id as sub_a from submissions where team_id = (select id from teams where name = 'Team A') \gset
select t.login('b'); set role authenticated;
select t.fails(format('insert into answers (submission_id, question_id, text_answer) values (%L, (select id from questions where label = ''Q2''), ''hack'')', :'sub_a'), 'team B cannot write an answer into team A submission');
select t.ok(t.changes(format('update answers set text_answer = ''hack'' where submission_id = %L', :'sub_a')) = 0, 'team B cannot change team A answers');
select t.ok(t.changes(format('update submissions set video_link = ''https://evil.example'' where id = %L', :'sub_a')) = 0, 'team B cannot change team A submission');
select t.fails($$insert into submissions (team_id, sprint_id) select (select id from teams where name='Team A'), id from sprints$$,
  'team B cannot create a submission for team A');
select t.fails($$insert into marks (team_id, question_id, points) select my_team_id(), id, 5 from questions limit 1$$,
  'a team cannot write marks');
select t.ok(t.changes($$update sprints set due_on = now() - interval '1 day'$$) = 0, 'a team cannot change sprint settings');
select t.fails($$select change_sprint_stage((select id from sprints), 'marking')$$, 'a team cannot change a sprint stage', 'Only organisers');

-- Deadline passes under the "locked" rule
reset role; select t.login('org'); set role authenticated;
update sprints set due_on = now() - interval '1 hour';
reset role; select t.login('a'); set role authenticated;
select t.ok(t.changes($$update submissions set video_link = 'https://example.com/late'$$) = 0, 'locked sprint: team A cannot edit after the deadline');
reset role; select t.login('b'); set role authenticated;
select t.fails($$insert into submissions (team_id, sprint_id, state) select my_team_id(), id, 'sent' from sprints$$,
  'locked sprint: team B cannot start after the deadline');

-- Accepted with penalty: team B sends late
reset role; select t.login('org'); set role authenticated;
update sprints set late_rule = 'accepted_with_penalty', late_penalty = 5;
reset role; select t.login('b'); set role authenticated;
insert into submissions (team_id, sprint_id, state, video_link) select my_team_id(), id, 'sent', 'https://example.com/b' from sprints;
select t.ok((select marked_late from submissions), 'late rule: team B send is labelled late');

-- Marking
reset role; select t.login('org'); set role authenticated;
select change_sprint_stage((select id from sprints), 'marking');
reset role; select t.login('a'); set role authenticated;
select t.ok(t.changes($$update submissions set video_link = 'x'$$) = 0, 'marking: team A cannot edit');
reset role; select t.login('org'); set role authenticated;
update submissions set reopened = true where team_id = (select id from teams where name = 'Team A');
reset role; select t.login('a'); set role authenticated;
select t.ok(t.changes($$update submissions set video_link = 'https://example.com/a2'$$) = 1, 'organiser reopened the sprint for team A only: team A can edit');
select t.ok((select reopened from submissions) = true, 'reopened flag stays on');
select t.fails($$insert into answers (submission_id, question_id, link) select s.id, q.id, 'https://example.com' from submissions s, questions q where q.label = 'Q3'$$,
  'a short question refuses a link answer', 'takes a short answer');
select t.fails($$insert into answers (submission_id, question_id, text_answer) select s.id, q.id, repeat('x', 20001) from submissions s, questions q where q.label = 'Q3'$$,
  'an answer over 20000 characters is refused');
select t.fails($$update submissions set video_link = 'javascript:alert(1)'$$, 'a video link that is not a web link is refused');
select t.fails($$update answers set text_answer = 'x', updated_at = updated_at - interval '1 second'$$,
  'a stale save is refused instead of overwriting a teammate', 'Someone on your team');
select t.ok(t.changes($$update answers set text_answer = 'Our improved answer'$$) = 1, 'a normal autosave works');

reset role; select t.login('org'); set role authenticated;
select t.fails($$insert into marks (team_id, question_id, points) select (select id from teams where name='Team A'), id, 61 from questions where label='Q1'$$,
  'a mark above the maximum is refused', 'above the maximum of 60');
insert into marks (team_id, question_id, points, feedback) select (select id from teams where name='Team A'), id, p, 'Good' from questions q join (values ('Q1',50),('Q2',20),('Q3',10)) v(l,p) on v.l = q.label;
insert into marks (team_id, video_item_id, points) select (select id from teams where name='Team A'), id, 70 from video_items;
insert into marks (team_id, question_id, points) select (select id from teams where name='Team B'), id, points from questions;
insert into marks (team_id, video_item_id, points) select (select id from teams where name='Team B'), id, points from video_items;
update marks set points = 45 where question_id = (select id from questions where label = 'Q1') and team_id = (select id from teams where name='Team A');
update marks set points = 50 where question_id = (select id from questions where label = 'Q1') and team_id = (select id from teams where name='Team A');

reset role; select t.login('a'); set role authenticated;
select t.ok(t.count('select 1 from marks') = 0, 'before publishing: team A sees no marks');
select t.ok(t.count('select 1 from leaderboard') = 0, 'before publishing: the leaderboard is empty');

reset role; select t.login('org'); set role authenticated;
select t.fails($$update marks set published = true$$, 'marks cannot be published one by one', 'only published by publishing the sprint');
select change_sprint_stage((select id from sprints), 'published');
select t.ok(t.count('select 1 from marks where not published') = 0, 'publishing makes every mark visible together');
select t.fails($$update marks set points = 1$$, 'published marks cannot be edited', 'cannot be edited');
select t.fails($$update questions set label = 'Q9' where label = 'Q1'$$, 'labels are frozen once teams have started', 'cannot change');

reset role; select t.login('a'); set role authenticated;
select t.ok(t.count('select 1 from marks') = 4, 'after publishing: team A sees its own 4 marks');
select t.ok(t.count('select 1 from marks where team_id <> my_team_id()') = 0, 'team A never sees team B marks');
select t.ok((select total from leaderboard where team_name = 'Team A') = 76.00, 'leaderboard: activity 80 and video 70 gives 76');
select t.ok((select total from leaderboard where team_name = 'Team B') = 95.00, 'leaderboard: 100 minus the late penalty of 5 gives 95');
select t.ok((select rank from leaderboard where team_name = 'Team A') = 2 and (select rank from leaderboard where team_name = 'Team B') = 1, 'leaderboard ranks highest first');
select t.ok((select array_agg(attname::text order by attnum) from pg_attribute where attrelid = 'leaderboard'::regclass and attnum > 0)
  = array['team_name', 'rank', 'total'], 'leaderboard exposes only team name, rank and total');

-- A signed-in stranger (an account with no team) sees nothing
reset role; select t.login('d'); set role authenticated;
select t.ok(t.count('select 1 from sprints') = 0 and t.count('select 1 from leaderboard') = 0 and t.count('select 1 from questions') = 0,
  'a signed-in account with no team sees no sprints, questions or leaderboard');

-- Organiser notes stay private
reset role; select t.login('org'); set role authenticated;
insert into team_notes (team_id, note) select id, 'Strong video' from teams where name = 'Team A';
reset role; select t.login('a'); set role authenticated;
select t.ok(t.count('select 1 from team_notes') = 0, 'team A cannot read organiser notes');
select t.fails($$insert into team_notes (team_id, note) select my_team_id(), 'x'$$, 'team A cannot write notes');
select t.fails($$delete from marks$$, 'nobody can delete marks');
select t.ok(t.changes($$delete from questions$$) = 0, 'team A cannot delete questions');

-- Sprint 2: hidden while draft, not counted until published, late penalty cannot push a score below 0
reset role; select t.login('org'); set role authenticated;
insert into sprints (number, name, opens_on, due_on, late_rule, late_penalty)
  values (2, 'Sprint 2', now() - interval '2 days', now() - interval '1 day', 'accepted_with_penalty', 150);
reset role; select t.login('a'); set role authenticated;
select t.ok(t.count('select 1 from sprints') = 1, 'a draft sprint is hidden from teams');
reset role; select t.login('org'); set role authenticated;
select t.ok(t.changes($$delete from questions$$) = 0, 'organiser cannot delete questions of a sprint that is not a draft');
insert into questions (sprint_id, label, question_text, answer_type, points, position) select id, 'Q1', 'Question', 'long', 100, 1 from sprints where number = 2;
insert into video_items (sprint_id, label, what_to_look_for, points) select id, 'V1', 'Intro', 100 from sprints where number = 2;
select change_sprint_stage((select id from sprints where number = 2), 'open');
reset role; select t.login('b'); set role authenticated;
insert into submissions (team_id, sprint_id, state) select my_team_id(), id, 'sent' from sprints where number = 2;
select t.ok((select marked_late from submissions s join sprints p on p.id = s.sprint_id where p.number = 2), 'sprint 2: team B is late');
reset role; select t.login('org'); set role authenticated;
select change_sprint_stage((select id from sprints where number = 2), 'marking');
insert into marks (team_id, question_id, points) select (select id from teams where name = 'Team A'), id, 100 from questions where label = 'Q1' and sprint_id = (select id from sprints where number = 2);
insert into marks (team_id, video_item_id, points) select (select id from teams where name = 'Team A'), id, 100 from video_items where sprint_id = (select id from sprints where number = 2);
insert into marks (team_id, question_id, points) select (select id from teams where name = 'Team B'), id, 10 from questions where label = 'Q1' and sprint_id = (select id from sprints where number = 2);
insert into marks (team_id, video_item_id, points) select (select id from teams where name = 'Team B'), id, 10 from video_items where sprint_id = (select id from sprints where number = 2);
reset role; select t.login('a'); set role authenticated;
select t.ok((select total from leaderboard where team_name = 'Team A') = 76.00, 'a sprint still being marked does not change the leaderboard');
reset role; select t.login('org'); set role authenticated;
select t.fails($$update questions set points = 50 where label = 'Q1' and sprint_id = (select id from sprints where number = 2)$$,
  'points cannot drop below a mark already given', 'already has a mark above 50 points');
select change_sprint_stage((select id from sprints where number = 2), 'published');
select t.fails($$update sprints set activity_weight = 1, video_weight = 3 where number = 2$$, 'a published sprint cannot have its weights changed', 'Its scores are final');
select t.fails($$update questions set points = 200 where label = 'Q1' and sprint_id = (select id from sprints where number = 2)$$, 'a published sprint cannot have its questions changed', 'Its scores are final');
select t.ok(t.changes($$update sprints set archived_at = now() where number = 2$$) = 1, 'a published sprint can still be archived');
update sprints set archived_at = null where number = 2;
select t.fails($$insert into marks (team_id, question_id, points) select (select id from teams where name = 'Team C'), id, 50 from questions where label = 'Q1' and sprint_id = (select id from sprints where number = 2)$$,
  'a published sprint takes no new marks', 'is published');
reset role; select t.login('a'); set role authenticated;
select t.ok((select total from leaderboard where team_name = 'Team A') = 88.00, 'two sprints: the total is the average of 76 and 100');
select t.ok((select total from leaderboard where team_name = 'Team B') = 47.50, 'a late penalty never takes a sprint score below 0: (95 + 0) / 2');
select t.ok((select total from leaderboard where team_name = 'Team C') = 0.00, 'a team with no work scores 0 and still appears');
select t.ok((select rank from leaderboard where team_name = 'Team C') = 3, 'ranks follow the totals');

-- Sprint 3: "open until I close it" accepts late work with no penalty, and an open sprint keeps both halves at 100
reset role; select t.login('org'); set role authenticated;
insert into sprints (number, name, opens_on, due_on, late_rule, late_penalty)
  values (3, 'Sprint 3', now() - interval '2 days', now() - interval '1 day', 'open_until_closed', 50);
insert into questions (sprint_id, label, question_text, answer_type, points, position) select id, 'Q1', 'Question', 'long', 50, 1 from sprints where number = 3;
insert into questions (sprint_id, label, question_text, answer_type, points, position) select id, 'Q2', 'Question', 'long', 50, 2 from sprints where number = 3;
insert into video_items (sprint_id, label, what_to_look_for, points) select id, 'V1', 'Intro', 100 from sprints where number = 3;
select change_sprint_stage((select id from sprints where number = 3), 'open');
select t.fails($$update questions set points = 40 where label = 'Q1' and sprint_id = (select id from sprints where number = 3)$$,
  'an open sprint refuses an edit that breaks the 100-point total', 'Questions add up to 90');
begin;
update questions set points = 60 where label = 'Q1' and sprint_id = (select id from sprints where number = 3);
update questions set points = 40 where label = 'Q2' and sprint_id = (select id from sprints where number = 3);
commit;
select t.ok((select sum(points) from questions where sprint_id = (select id from sprints where number = 3)) = 100, 'several edits together are fine when the total is 100 again');
reset role; select t.login('c'); set role authenticated;
insert into submissions (team_id, sprint_id, state) select my_team_id(), id, 'sent' from sprints where number = 3;
select t.ok((select marked_late from submissions s join sprints p on p.id = s.sprint_id where p.number = 3), 'open until closed: late work is accepted and labelled late');
reset role; select t.login('org'); set role authenticated;
update questions set answer_type = 'link' where label = 'Q1' and sprint_id = (select id from sprints where number = 3);
update questions set answer_type = 'file' where label = 'Q2' and sprint_id = (select id from sprints where number = 3);
reset role; select t.login('c'); set role authenticated;
select t.fails($$insert into answers (submission_id, question_id, text_answer) select s.id, q.id, 'typed' from submissions s join questions q on q.sprint_id = s.sprint_id where q.label = 'Q1' and s.sprint_id = (select id from sprints where number = 3)$$,
  'a link question refuses typed text', 'takes a link answer');
select t.fails($$insert into answers (submission_id, question_id, link) select s.id, q.id, 'https://example.com/x' from submissions s join questions q on q.sprint_id = s.sprint_id where q.label = 'Q2' and s.sprint_id = (select id from sprints where number = 3)$$,
  'a file question refuses a link', 'takes a file answer');
select t.ok(t.changes($$insert into answers (submission_id, question_id, link) select s.id, q.id, 'https://example.com/x' from submissions s join questions q on q.sprint_id = s.sprint_id where q.label = 'Q1' and s.sprint_id = (select id from sprints where number = 3)$$) = 1,
  'a link question accepts a link');
reset role; select t.login('org'); set role authenticated;
select change_sprint_stage((select id from sprints where number = 3), 'marking');
insert into marks (team_id, question_id, points) select (select id from teams where name = 'Team C'), id, points from questions where sprint_id = (select id from sprints where number = 3);
insert into marks (team_id, video_item_id, points) select (select id from teams where name = 'Team C'), id, points from video_items where sprint_id = (select id from sprints where number = 3);
select change_sprint_stage((select id from sprints where number = 3), 'published');
reset role; select t.login('c'); set role authenticated;
select t.ok((select total from leaderboard where team_name = 'Team C') = 33.33, 'open until closed: no penalty is taken off, so 100 averaged with two zeros gives 33.33');

-- Two teams whose totals differ by less than the 2 decimals shown must share a rank
reset role; select t.login('org'); set role authenticated;
insert into teams (name) values ('Team D'), ('Team E');
insert into sprints (number, name, opens_on, due_on, activity_weight, video_weight) values (4, 'Sprint 4', now() - interval '2 days', now() + interval '3 days', 1, 1);
insert into questions (sprint_id, label, question_text, answer_type, points, position) select id, 'Q1', 'Question', 'long', 100, 1 from sprints where number = 4;
insert into video_items (sprint_id, label, what_to_look_for, points) select id, 'V1', 'Intro', 100 from sprints where number = 4;
select change_sprint_stage((select id from sprints where number = 4), 'open');
select change_sprint_stage((select id from sprints where number = 4), 'marking');
insert into marks (team_id, question_id, points) select (select id from teams where name = 'Team D'), id, 80.002 from questions where sprint_id = (select id from sprints where number = 4);
insert into marks (team_id, video_item_id, points) select (select id from teams where name = 'Team D'), id, 80.002 from video_items where sprint_id = (select id from sprints where number = 4);
insert into marks (team_id, question_id, points) select (select id from teams where name = 'Team E'), id, 80.004 from questions where sprint_id = (select id from sprints where number = 4);
insert into marks (team_id, video_item_id, points) select (select id from teams where name = 'Team E'), id, 80.004 from video_items where sprint_id = (select id from sprints where number = 4);
select change_sprint_stage((select id from sprints where number = 4), 'published');
select t.ok((select total from leaderboard where team_name = 'Team D') = (select total from leaderboard where team_name = 'Team E')
        and (select rank from leaderboard where team_name = 'Team D') = (select rank from leaderboard where team_name = 'Team E'),
  'teams that show the same total share a rank');

reset role;
select t.fails($$set role anon; select change_sprint_stage(gen_random_uuid(), 'open')$$, 'signed-out visitors cannot call database functions', 'permission denied');
select t.fails($$set role anon; select * from marks$$, 'signed-out visitors read nothing');
\echo ALL GUARD TESTS PASSED
