-- Additive change: existing students retain unknown birth dates.
alter table public.crm_students add column if not exists birth_date date;
-- Service-only, atomic with existing referral-aware create flow.
create or replace function public.crm_student_create_with_birth_date(p_actor uuid,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; dob date; sid uuid; aid uuid;
begin
  dob:=nullif(p_data->>'birth_date','')::date;
  if dob is not null and dob>(now() at time zone 'America/Santiago')::date then
    return jsonb_build_object('error','Fecha de nacimiento inválida');
  end if;
  aid:=(p_data->>'academy_id')::uuid;
  result:=public.crm_referrals('student_create',p_actor,p_data);
  if result ? 'error' then return result; end if;
  sid:=(result->>'id')::uuid;
  update public.crm_students set birth_date=dob where id=sid and academy_id=aid;
  if not found then raise exception 'Alumno no encontrado'; end if;
  return result;
end $$;
revoke all on function public.crm_student_create_with_birth_date(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.crm_student_create_with_birth_date(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
