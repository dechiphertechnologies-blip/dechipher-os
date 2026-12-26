-- Reply to a specific message: the new message points at the one it answers, which is shown quoted above it.
alter table public.messages add column reply_to_id uuid references public.messages(id) on delete set null;
create index messages_reply_to_idx on public.messages (reply_to_id) where reply_to_id is not null;

-- A reply must answer a message in the same conversation, and which message it answers can't be changed later
create or replace function public.messages_reply_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.reply_to_id is distinct from old.reply_to_id and new.reply_to_id is not null then raise exception 'Only the message text can be changed'; end if;
    return new;
  end if;
  if new.reply_to_id is not null and not exists (
    select 1 from public.messages r where r.id = new.reply_to_id and r.conversation_id = new.conversation_id) then
    raise exception 'You can only reply to a message in this conversation';
  end if;
  return new;
end $$;
revoke execute on function public.messages_reply_guard() from public, anon, authenticated;
create trigger messages_reply_guard before insert or update on public.messages for each row execute function public.messages_reply_guard();
