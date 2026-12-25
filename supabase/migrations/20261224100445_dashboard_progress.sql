begin;
alter table public.roadmaps add column revision bigint not null default 1 check (revision > 0);
create function private.track_roadmap_progress() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  update public.roadmaps set revision = revision + 1 where id = new.roadmap_id;
  return new;
end;
$$;
revoke all on function private.track_roadmap_progress() from public, anon, authenticated;
create trigger track_roadmap_progress after update of completed on public.roadmap_tasks
for each row when (old.completed is distinct from new.completed)
execute function private.track_roadmap_progress();

create function public.set_task_completion(task_id uuid, is_completed boolean, expected_completed boolean)
returns setof public.roadmap_tasks language plpgsql security invoker set search_path = '' as $$
declare actor uuid := auth.uid(); task public.roadmap_tasks;
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if is_completed is null or expected_completed is null then raise exception 'Completion flags are required'; end if;
  perform id from public.profiles where id = actor for update;
  select t.* into task from public.roadmap_tasks t join public.roadmaps r on r.id = t.roadmap_id
    where t.id = task_id and t.user_id = actor and r.status = 'active' for update of t;
  if not found then raise exception 'Task not found or roadmap archived' using errcode = 'P0002'; end if;
  if task.completed <> expected_completed and task.completed <> is_completed then
    raise exception 'Task changed; refresh and try again' using errcode = '40001';
  end if;
  return query update public.roadmap_tasks set completed = is_completed where id = task_id returning *;
end;
$$;
revoke all on function public.set_task_completion(uuid, boolean, boolean) from public, anon;
grant execute on function public.set_task_completion(uuid, boolean, boolean) to authenticated;

create function public.replace_roadmap(expected_id uuid, expected_revision bigint, quiz jsonb, document jsonb, tasks jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare actor uuid := auth.uid(); current_plan public.roadmaps; new_id uuid;
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  perform id from public.profiles where id = actor for update;
  select * into current_plan from public.roadmaps where user_id = actor and status = 'active' for update;
  if not found or current_plan.id is distinct from expected_id or current_plan.revision is distinct from expected_revision then
    raise exception 'Progress changed during generation. Try again.' using errcode = '40001';
  end if;
  update public.roadmaps set status = 'archived' where id = current_plan.id;
  new_id := public.save_initial_roadmap(quiz, document, tasks);
  update public.roadmaps set version = current_plan.version + 1 where id = new_id;
  return new_id;
end;
$$;
revoke all on function public.replace_roadmap(uuid, bigint, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.replace_roadmap(uuid, bigint, jsonb, jsonb, jsonb) to authenticated;
commit;
