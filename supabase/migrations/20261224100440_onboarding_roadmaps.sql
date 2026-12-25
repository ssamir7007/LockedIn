begin;
alter table public.roadmap_tasks add column estimated_minutes integer not null default 60 check (estimated_minutes between 15 and 4800);

-- Internal counters have no client table grants. A single atomic UPSERT reserves
-- one request, including retries, before contacting the provider.
create table private.ai_daily_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  requests integer not null check (requests between 1 and 30),
  primary key (user_id, usage_date)
);
alter table private.ai_daily_usage enable row level security;
revoke all on private.ai_daily_usage from public, anon, authenticated;
create function private.reserve_ai_request() returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); used integer;
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  insert into private.ai_daily_usage(user_id, usage_date, requests)
  values (actor, (now() at time zone 'UTC')::date, 1)
  on conflict (user_id, usage_date) do update
    set requests = private.ai_daily_usage.requests + 1
    where private.ai_daily_usage.requests < 30
  returning requests into used;
  return used is not null;
end;
$$;
revoke all on function private.reserve_ai_request() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.reserve_ai_request() to authenticated;

-- Only an invoker wrapper is exposed by PostgREST. The private helper accepts
-- no user ID or limit argument and can only consume the caller's own quota.
create function public.reserve_ai_request() returns boolean
language sql security invoker set search_path = '' as $$ select private.reserve_ai_request(); $$;
revoke all on function public.reserve_ai_request() from public, anon;
grant execute on function public.reserve_ai_request() to authenticated;

-- One transaction saves quiz, nested plan, and normalized tasks. Profile locking
-- serializes concurrent submissions; duplicate initial saves return the same ID.
create function public.save_initial_roadmap(quiz jsonb, document jsonb, tasks jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare actor uuid := auth.uid(); roadmap_id uuid; item jsonb;
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  perform id from public.profiles where id = actor for update;
  if not found then raise exception 'Profile not found'; end if;
  select id into roadmap_id from public.roadmaps where user_id = actor and status = 'active';
  if found then return roadmap_id; end if;
  if jsonb_typeof(quiz) <> 'object' or jsonb_typeof(document) <> 'object'
     or jsonb_typeof(tasks) <> 'array' or jsonb_array_length(tasks) not between 1 and 48 then
    raise exception 'Invalid roadmap payload';
  end if;
  if quiz->>'target_field' = 'undecided' then raise exception 'Choose a field first'; end if;
  update public.profiles set
    school_year = (quiz->>'school_year')::smallint,
    graduation_date = (quiz->>'graduation_date')::date,
    target_field = (quiz->>'target_field')::public.career_field,
    weekly_hours = (quiz->>'weekly_hours')::smallint,
    languages = array(select jsonb_array_elements_text(quiz->'languages')),
    dsa_level = (quiz->>'dsa_level')::public.difficulty,
    projects = quiz->>'projects', internships = quiz->>'internships',
    goals = array(select jsonb_array_elements_text(quiz->'goals')),
    timezone = quiz->>'timezone', onboarding_completed = true
  where id = actor;
  insert into public.roadmaps(user_id, title, field, plan, quiz_snapshot)
    values (actor, document->>'title', (quiz->>'target_field')::public.career_field, document, quiz)
    returning id into roadmap_id;
  for item in select value from jsonb_array_elements(tasks) loop
    insert into public.roadmap_tasks(user_id, roadmap_id, title, description, kind, resource_id,
      semester, month, week, due_date, sort_order, estimated_minutes)
    values (actor, roadmap_id, item->>'title', item->>'description', (item->>'kind')::public.task_kind,
      (item->>'resource_id')::uuid, (item->>'semester')::integer, (item->>'month')::integer,
      (item->>'week')::integer, (item->>'due_date')::date, (item->>'sort_order')::integer,
      (item->>'estimated_minutes')::integer);
  end loop;
  return roadmap_id;
end;
$$;
revoke all on function public.save_initial_roadmap(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_initial_roadmap(jsonb, jsonb, jsonb) to authenticated;
commit;
