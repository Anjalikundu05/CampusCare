create index if not exists sent_messages_recipient_user_id_idx
  on public.sent_messages (recipient_user_id);
