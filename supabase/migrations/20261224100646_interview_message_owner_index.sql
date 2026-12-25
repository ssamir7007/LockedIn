-- Cover the composite foreign key used for session lookups and cascading deletes.
create index interview_messages_session_owner_idx
  on public.interview_messages (session_id, user_id);
