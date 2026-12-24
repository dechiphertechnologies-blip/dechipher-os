-- Department desks: a conversation between a department and a person, or between two departments.
-- (The new kind is added on its own: Postgres can't use a new enum value in the same transaction that adds it.)
alter type public.conversation_kind add value if not exists 'desk';
