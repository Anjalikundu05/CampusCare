create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(1);
select extensions.lives_ok($$do $catalog_test$
begin
  if not exists (
    select 1
    from pg_proc
    where oid = 'public.check_in_opd_appointment(uuid)'::regprocedure
  ) then
    raise exception 'Prompt 8 check-in RPC is missing';
  end if;
  if not exists (
    select 1
    from pg_proc
    where oid = 'public.add_walk_in_opd_queue(uuid, uuid)'::regprocedure
  ) then
    raise exception 'Prompt 8 walk-in RPC is missing';
  end if;
  if not exists (
    select 1
    from pg_proc
    where oid = 'public.call_next_opd_queue(uuid)'::regprocedure
  ) then
    raise exception 'Prompt 8 call-next RPC is missing';
  end if;
  if not exists (
    select 1
    from pg_proc
    where oid = 'public.recall_opd_queue_entry(uuid)'::regprocedure
  ) then
    raise exception 'Prompt 8 recall RPC is missing';
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'queue_board'
      and column_name not in ('token_number', 'status', 'officer_room')
  ) then
    raise exception 'Public queue board exposes columns outside the permitted token and queue fields';
  end if;
end;
$catalog_test$;$$, 'Assertion group: catalog_test');

select * from extensions.finish();
rollback;
