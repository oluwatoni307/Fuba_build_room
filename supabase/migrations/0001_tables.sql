-- Step 2: the 8 data tables. Facts only: no score, rank or total is stored.
-- Nothing is deleted for real: sprints and submissions carry archived_at.

create type sprint_stage as enum ('draft', 'open', 'marking', 'published');
create type late_rule as enum ('locked', 'accepted_with_penalty', 'open_until_closed');
create type answer_type as enum ('short', 'long', 'list', 'file', 'link');
create type submission_state as enum ('draft', 'sent');

create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- A team's login is auth.users. The organiser is an auth user whose
-- app_metadata has role = 'organiser'. No extra table is needed for either.
create table teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  user_id uuid unique references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table sprints (
  id uuid primary key default gen_random_uuid(),
  number int not null unique check (number > 0),
  name text not null,
  opens_on timestamptz not null,
  due_on timestamptz not null,
  scoring_on timestamptz,
  stage sprint_stage not null default 'draft',
  activity_weight numeric not null default 1.5 check (activity_weight > 0),
  video_weight numeric not null default 1 check (video_weight > 0),
  late_rule late_rule not null default 'locked',
  late_penalty numeric not null default 0 check (late_penalty >= 0),
  video_brief text not null default '',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_on > opens_on)
);

create table materials (
  id uuid primary key default gen_random_uuid(),
  sprint_id uuid not null references sprints (id),
  title text not null,
  file_path text,
  link text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((file_path is null) <> (link is null)),
  -- Only web links, so a link can never run script when someone clicks it.
  check (link is null or (link ~* '^https?://\S+$' and length(link) <= 2000))
);

create table questions (
  id uuid primary key default gen_random_uuid(),
  sprint_id uuid not null references sprints (id),
  label text not null,
  question_text text not null,
  answer_type answer_type not null,
  points int not null check (points > 0),
  position int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sprint_id, label)
);

create table video_items (
  id uuid primary key default gen_random_uuid(),
  sprint_id uuid not null references sprints (id),
  label text not null,
  what_to_look_for text not null,
  points int not null check (points > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sprint_id, label)
);

create table submissions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams (id),
  sprint_id uuid not null references sprints (id),
  video_link text,
  state submission_state not null default 'draft',
  sent_at timestamptz,
  marked_late boolean not null default false,
  reopened boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, sprint_id),
  check (video_link is null or (video_link ~* '^https?://\S+$' and length(video_link) <= 2000))
);

create table answers (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references submissions (id),
  question_id uuid not null references questions (id),
  text_answer text,
  file_path text,
  link text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (submission_id, question_id),
  check (text_answer is null or length(text_answer) <= 20000),
  check (link is null or (link ~* '^https?://\S+$' and length(link) <= 2000))
);

create table marks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams (id),
  question_id uuid references questions (id),
  video_item_id uuid references video_items (id),
  points numeric not null check (points >= 0),
  feedback text not null default '',
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((question_id is null) <> (video_item_id is null))
);
create unique index marks_one_per_question on marks (team_id, question_id) where question_id is not null;
create unique index marks_one_per_video_item on marks (team_id, video_item_id) where video_item_id is not null;

do $$
declare t text;
begin
  foreach t in array array['teams','sprints','materials','questions','video_items','submissions','answers','marks'] loop
    execute format('create trigger %I before update on %I for each row execute function set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;
