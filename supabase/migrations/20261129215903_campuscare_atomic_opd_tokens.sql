create table public.opd_token_counters (
  officer_id uuid not null references public.officer_profiles(id) on delete cascade,
  queue_date date not null,
  last_token integer not null,
  constraint opd_token_counters_pkey primary key (officer_id, queue_date),
  constraint opd_token_counters_nonnegative check (last_token >= 0)
);

alter table public.opd_token_counters enable row level security;

revoke all on table public.opd_token_counters from public, anon, authenticated, service_role;

insert into public.opd_token_counters (officer_id, queue_date, last_token)
select officer_id, queue_date, max(token_number)
from public.opd_queue_entries
group by officer_id, queue_date
on conflict (officer_id, queue_date)
do update
set last_token = greatest(opd_token_counters.last_token, excluded.last_token);

create or replace function public.next_token(p_officer_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_queue_date date := (timezone('Asia/Kolkata', now()))::date;
  v_next_token integer;
begin
  if p_officer_id is null then
    raise exception 'Officer is required';
  end if;

  if not exists (
    select 1
    from public.officer_profiles
    where id = p_officer_id
  ) then
    raise exception 'Officer not found';
  end if;

  insert into public.opd_token_counters as token_counter (
    officer_id,
    queue_date,
    last_token
  )
  select
    p_officer_id,
    v_queue_date,
    coalesce(max(token_number), 0) + 1
  from public.opd_queue_entries
  where officer_id = p_officer_id
    and queue_date = v_queue_date
  on conflict (officer_id, queue_date)
  do update
  set last_token = greatest(token_counter.last_token + 1, excluded.last_token)
  returning last_token into v_next_token;

  return v_next_token;
end;
$$;

revoke all on function public.next_token(uuid) from public, anon;
grant execute on function public.next_token(uuid) to authenticated, service_role;

revoke all on function public.book_appointment(uuid, text, text) from public, anon, service_role;
grant execute on function public.book_appointment(uuid, text, text) to authenticated;
