create extension if not exists pgtap with schema extensions;

begin;
select extensions.plan(1);
set local role postgres;

select extensions.lives_ok($$do $prompt13_schema$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'active'
      and data_type = 'boolean'
  ) then
    raise exception 'Prompt 13 profile active column is missing';
  end if;

  if not has_function_privilege('authenticated', 'public.get_admin_analytics(timestamptz,timestamptz)', 'EXECUTE')
    or has_function_privilege('anon', 'public.get_admin_analytics(timestamptz,timestamptz)', 'EXECUTE')
  then
    raise exception 'Admin analytics function privileges are incorrect';
  end if;

  if not has_function_privilege('authenticated', 'public.log_admin_audit(text,text,uuid,jsonb)', 'EXECUTE')
    or has_function_privilege('anon', 'public.log_admin_audit(text,text,uuid,jsonb)', 'EXECUTE')
  then
    raise exception 'Secure audit helper privileges are incorrect';
  end if;

  if has_table_privilege('authenticated', 'public.audit_logs', 'INSERT')
    or has_table_privilege('anon', 'public.audit_logs', 'INSERT')
  then
    raise exception 'Authenticated or anonymous clients can insert audit records directly';
  end if;

  if not has_function_privilege('authenticated', 'public.upsert_responder_roster(uuid,uuid,timestamptz,timestamptz,integer)', 'EXECUTE')
    or has_function_privilege('anon', 'public.upsert_responder_roster(uuid,uuid,timestamptz,timestamptz,integer)', 'EXECUTE')
  then
    raise exception 'Responder roster function privileges are incorrect';
  end if;
end;
$prompt13_schema$;$$, 'Assertion group: prompt13_schema');

select * from extensions.finish();
rollback;
