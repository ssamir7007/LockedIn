-- LockedIn foundation. User-owned data is isolated by RLS and composite FKs.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.career_field as enum ('swe', 'ml_ai', 'security', 'data', 'web3', 'undecided');
create type public.difficulty as enum ('beginner', 'intermediate', 'advanced');
create type public.task_kind as enum ('course', 'project', 'leetcode', 'networking', 'resume');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (char_length(full_name) <= 80),
  school_year smallint check (school_year between 1 and 8),
  graduation_date date,
  target_field public.career_field,
  weekly_hours smallint check (weekly_hours between 1 and 80),
  languages text[] not null default '{}',
  dsa_level public.difficulty,
  projects text not null default '',
  internships text not null default '',
  goals text[] not null default '{}' check (goals <@ array['internship', 'full_time', 'grad_school']::text[]),
  timezone text not null default 'UTC',
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  url text not null unique check (url ~ '^https://[^[:space:]]+$'),
  type text not null check (type in ('course', 'book', 'practice', 'roadmap', 'article', 'video')),
  field public.career_field not null,
  difficulty public.difficulty not null,
  cost text not null check (cost in ('free', 'freemium', 'paid')),
  created_at timestamptz not null default now()
);

create table public.roadmaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'My roadmap' check (char_length(title) between 1 and 200),
  field public.career_field not null,
  version integer not null default 1 check (version > 0),
  status text not null default 'active' check (status in ('active', 'archived')),
  -- Application validates the nested semester/month/week document with Zod in step 2.
  plan jsonb not null check (jsonb_typeof(plan) = 'object'),
  quiz_snapshot jsonb not null default '{}' check (jsonb_typeof(quiz_snapshot) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index roadmaps_one_active_per_user on public.roadmaps(user_id) where status = 'active';
create index roadmaps_user_created_idx on public.roadmaps(user_id, created_at desc);

create table public.roadmap_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  roadmap_id uuid not null,
  title text not null check (char_length(title) between 1 and 300),
  description text not null default '',
  kind public.task_kind not null,
  resource_id uuid references public.resources(id) on delete restrict,
  semester integer not null check (semester > 0),
  month integer not null check (month between 1 and 12),
  week integer not null check (week between 1 and 53),
  due_date date,
  sort_order integer not null default 0,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (roadmap_id, user_id) references public.roadmaps(id, user_id) on delete cascade
);
create index roadmap_tasks_user_due_idx on public.roadmap_tasks(user_id, due_date);
create index roadmap_tasks_roadmap_idx on public.roadmap_tasks(roadmap_id, user_id);
create index roadmap_tasks_resource_idx on public.roadmap_tasks(resource_id);

create table public.leetcode_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  url text not null check (url ~ '^https://(www\.)?leetcode\.com/problems/[a-z0-9-]+/?([?#][^[:space:]]*)?$'),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  topic text not null check (char_length(topic) between 1 and 80),
  status text not null default 'attempted' check (status in ('attempted', 'solved', 'review')),
  practiced_on date not null default current_date,
  notes text not null default '' check (char_length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leetcode_logs_user_date_idx on public.leetcode_logs(user_id, practiced_on desc);
create index leetcode_logs_user_topic_idx on public.leetcode_logs(user_id, topic);

create table public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('dsa', 'system_design', 'behavioral')),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  score smallint check (score between 0 and 100),
  feedback jsonb check (feedback is null or jsonb_typeof(feedback) = 'object'),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index interview_sessions_user_date_idx on public.interview_sessions(user_id, started_at desc);

create table public.interview_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 30000),
  sequence integer not null check (sequence >= 0),
  created_at timestamptz not null default now(),
  unique (session_id, sequence),
  foreign key (session_id, user_id) references public.interview_sessions(id, user_id) on delete cascade
);
create index interview_messages_user_idx on public.interview_messages(user_id);

-- The only privileged function provisions a profile from the auth.users INSERT
-- trigger. It is not exposed through the API and cannot be called by clients.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80));
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
for each row execute function private.handle_new_user();

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function private.touch_updated_at() from public, anon, authenticated;

create function private.sync_task_completion() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.completed then
    if tg_op = 'INSERT' then new.completed_at = now();
    elsif not old.completed then new.completed_at = now();
    else new.completed_at = old.completed_at;
    end if;
  else new.completed_at = null;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_task_completion() from public, anon, authenticated;
create trigger sync_completion before insert or update on public.roadmap_tasks
for each row execute function private.sync_task_completion();

-- Explicit grants avoid relying on project-specific default privileges.
revoke all on public.profiles, public.resources, public.roadmaps, public.roadmap_tasks,
  public.leetcode_logs, public.interview_sessions, public.interview_messages from anon, authenticated;
grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.resources to authenticated;
grant select, insert, update, delete on public.roadmaps, public.roadmap_tasks,
  public.leetcode_logs, public.interview_sessions, public.interview_messages to authenticated;

alter table public.profiles enable row level security;
alter table public.resources enable row level security;
alter table public.roadmaps enable row level security;
alter table public.roadmap_tasks enable row level security;
alter table public.leetcode_logs enable row level security;
alter table public.interview_sessions enable row level security;
alter table public.interview_messages enable row level security;

create policy profiles_select_own on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy resources_read on public.resources for select to authenticated using (true);

do $$
declare table_name text;
begin
  foreach table_name in array array['roadmaps', 'roadmap_tasks', 'leetcode_logs', 'interview_sessions', 'interview_messages'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)', table_name || '_select_own', table_name);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', table_name || '_insert_own', table_name);
    execute format('create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', table_name || '_update_own', table_name);
    execute format('create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', table_name || '_delete_own', table_name);
  end loop;
  foreach table_name in array array['profiles', 'roadmaps', 'roadmap_tasks', 'leetcode_logs', 'interview_sessions'] loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()', table_name);
  end loop;
end;
$$;
commit;
