alter table public.crm_classes add column if not exists instructor_ids uuid[] not null default '{}';

create or replace function public.crm_validate_class_instructors()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if cardinality(new.instructor_ids) > 20 or
     cardinality(new.instructor_ids) <> (select count(distinct u.id) from unnest(new.instructor_ids) as u(id))
     or exists (select 1 from unnest(new.instructor_ids) as u(id)
       where not exists (select 1 from public.academy_members m where m.academy_id=new.academy_id and m.user_id=u.id and m.role in ('owner','admin','instructor')))
  then raise exception 'Instructores inválidos para esta academia' using errcode='23514'; end if;
  return new;
end $$;
drop trigger if exists crm_class_instructors_guard on public.crm_classes;
create trigger crm_class_instructors_guard before insert or update of instructor_ids,academy_id on public.crm_classes
for each row execute function public.crm_validate_class_instructors();

create or replace function public.crm_instructor_roster(p_academy uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.academy_members where academy_id=p_academy and user_id=auth.uid())
  then coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'role',r.role) order by r.name,r.id)
    from (select distinct u.id,coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'),''),nullif(trim(u.raw_user_meta_data->>'name'),''),'Instructor sin nombre') as name,m.role
      from public.academy_members m join auth.users u on u.id=m.user_id
      where m.academy_id=p_academy and m.role in ('owner','admin','instructor')) r),'[]'::jsonb)
  else '[]'::jsonb end;
$$;
revoke all on function public.crm_instructor_roster(uuid) from public,anon;
grant execute on function public.crm_instructor_roster(uuid) to authenticated;

create or replace function public.crm_edit_class(p_academy uuid,p_class uuid,p_name text,p_starts_at timestamptz,p_capacity integer,p_instructor_ids uuid[])
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v jsonb;
begin
  v := public.crm_edit_class(p_academy,p_class,p_name,p_starts_at,p_capacity);
  if v ? 'error' then return v; end if;
  update public.crm_classes set instructor_ids=p_instructor_ids where id=p_class and academy_id=p_academy;
  return v;
end $$;
revoke all on function public.crm_edit_class(uuid,uuid,text,timestamptz,integer,uuid[]) from public,anon,authenticated;
grant execute on function public.crm_edit_class(uuid,uuid,text,timestamptz,integer,uuid[]) to service_role;
notify pgrst,'reload schema';
