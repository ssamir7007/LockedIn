begin;
alter table public.interview_sessions
  add column pending_request_id uuid,
  add column pending_request_hash text,
  add column pending_until timestamptz,
  add column last_request_id uuid,
  add column last_request_hash text;

-- Short lease: only one generation can commit a turn. Crashed requests expire.
create function public.claim_interview_turn(target_id uuid, request_id uuid, request_hash text, expected_sequence integer, lease_id uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare s public.interview_sessions; n integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if request_id is null or lease_id is null or request_hash is null or request_hash !~ '^[a-f0-9]{64}$' or expected_sequence is null then raise exception 'Invalid request'; end if;
  select * into s from public.interview_sessions where id=target_id and user_id=auth.uid() for update;
  if not found then raise exception 'Session not found' using errcode='P0002'; end if;
  if s.last_request_id = request_id then
    if s.last_request_hash is distinct from request_hash then raise exception 'Request changed' using errcode='40001'; end if;
    return false; -- Already committed: replay stored state, do not call AI.
  end if;
  if s.status <> 'in_progress' or s.pending_until > now() then raise exception 'Session completed or busy' using errcode='40001'; end if;
  select count(*) into n from public.interview_messages where session_id=target_id and user_id=auth.uid();
  if n <> expected_sequence or n > 9 then raise exception 'Conversation changed' using errcode='40001'; end if;
  update public.interview_sessions set pending_request_id=lease_id, pending_request_hash=request_hash, pending_until=now()+interval '120 seconds' where id=target_id;
  return true;
end;
$$;

create function public.release_interview_turn(target_id uuid, request_id uuid)
returns void language sql security invoker set search_path = '' as $$
  update public.interview_sessions set pending_request_id=null,pending_request_hash=null,pending_until=null
  where id=target_id and user_id=auth.uid() and pending_request_id=request_id;
$$;

create function public.commit_interview_turn(target_id uuid, request_id uuid, request_hash text, expected_sequence integer, answer text, reply text, report jsonb, lease_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare s public.interview_sessions; n integer; answer_count integer; total_score integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into s from public.interview_sessions where id=target_id and user_id=auth.uid() for update;
  if not found then raise exception 'Session not found' using errcode='P0002'; end if;
  if s.status <> 'in_progress' or s.pending_request_id is distinct from lease_id or s.pending_request_hash is distinct from request_hash or s.pending_until is null or s.pending_until <= now() then
    raise exception 'Generation expired or session changed' using errcode='40001';
  end if;
  select count(*),count(*) filter(where role='user') into n,answer_count from public.interview_messages where session_id=target_id and user_id=auth.uid();
  if n is distinct from expected_sequence or n > 9 then raise exception 'Conversation changed' using errcode='40001'; end if;
  if answer is not null then
    if n=0 or n%2=0 or char_length(btrim(answer)) not between 1 and 5000 then raise exception 'Invalid answer'; end if;
    insert into public.interview_messages(user_id,session_id,role,content,sequence) values(auth.uid(),target_id,'user',answer,n);
    n := n+1; answer_count := answer_count+1;
  elsif n > 0 and report is null then raise exception 'Answer required';
  end if;
  if report is null then
    if reply is null or char_length(btrim(reply)) not between 1 and 6000 or answer_count>=5 then raise exception 'Invalid question'; end if;
    insert into public.interview_messages(user_id,session_id,role,content,sequence) values(auth.uid(),target_id,'assistant',reply,n);
  else
    if reply is not null or answer_count<1 or jsonb_typeof(report) <> 'object' then raise exception 'Invalid feedback'; end if;
    if not (report ?& array['summary','scores','strengths','improvements','next_steps','star']) then raise exception 'Incomplete feedback'; end if;
    if coalesce(report#>>'{scores,substance,score}','') !~ '^[0-5]$' or coalesce(report#>>'{scores,structure,score}','') !~ '^[0-5]$' or coalesce(report#>>'{scores,communication,score}','') !~ '^[0-5]$' then raise exception 'Invalid scores'; end if;
    if s.kind='behavioral' and jsonb_typeof(report->'star') is distinct from 'object' then raise exception 'STAR feedback required'; end if;
    total_score := round(((report#>>'{scores,substance,score}')::numeric+(report#>>'{scores,structure,score}')::numeric+(report#>>'{scores,communication,score}')::numeric)/15*100);
    update public.interview_sessions set status='completed',score=total_score,feedback=report,completed_at=now() where id=target_id;
  end if;
  update public.interview_sessions set last_request_id=request_id,last_request_hash=request_hash,pending_request_id=null,pending_request_hash=null,pending_until=null where id=target_id;
end;
$$;
revoke all on function public.claim_interview_turn(uuid,uuid,text,integer,uuid) from public,anon;
revoke all on function public.release_interview_turn(uuid,uuid) from public,anon;
revoke all on function public.commit_interview_turn(uuid,uuid,text,integer,text,text,jsonb,uuid) from public,anon;
grant execute on function public.claim_interview_turn(uuid,uuid,text,integer,uuid) to authenticated;
grant execute on function public.release_interview_turn(uuid,uuid) to authenticated;
grant execute on function public.commit_interview_turn(uuid,uuid,text,integer,text,text,jsonb,uuid) to authenticated;
commit;
