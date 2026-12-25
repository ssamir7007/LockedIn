begin;
create table public.grad_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  school text not null check (char_length(btrim(school)) between 1 and 90),
  program text not null default '' check (char_length(program) <= 90),
  deadline date not null check (deadline between date '1900-01-01' and date '9999-12-31'),
  submitted boolean not null default false,
  updated_at timestamptz not null default now()
);
create index grad_applications_owner_deadline on public.grad_applications(user_id, deadline);
create unique index grad_applications_unique on public.grad_applications
  (user_id, lower(btrim(school)), lower(btrim(program)), deadline);

alter table public.grad_applications enable row level security;
revoke all on public.grad_applications from public, anon, authenticated;
grant select, insert, update, delete on public.grad_applications to authenticated;
create policy "Manage own applications" on public.grad_applications for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create trigger touch_updated_at before update on public.grad_applications
  for each row execute function private.touch_updated_at();

-- A change while the model is running invalidates replace_roadmap's revision check.
create function private.touch_application_plan() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  update public.roadmaps set revision = revision + 1
    where user_id = coalesce(new.user_id, old.user_id) and status = 'active';
  return null;
end;
$$;
revoke all on function private.touch_application_plan() from public, anon, authenticated;
create trigger track_application_change after insert or update or delete on public.grad_applications
  for each row execute function private.touch_application_plan();
commit;
