create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.profiles (
    id,
    full_name,
    email,
    phone,
    college_id,
    department_or_hostel,
    role
  )
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'CampusCare User'),
    nullif(btrim(new.email), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'college_id'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'department_or_hostel'), ''),
    'patient'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;
