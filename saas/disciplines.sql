-- Apply once as an ordered migration after schema.sql.
begin;
alter table public.academies add column disciplines text[];
update public.academies set disciplines=array[discipline] where disciplines is null;
alter table public.academies alter column disciplines set not null;
alter table public.academies add constraint academies_disciplines_valid check (
 cardinality(disciplines) between 1 and 25 and array_position(disciplines,null) is null
);
create function public.crm_create_academy(p_user uuid,p_name text,p_country text,p_city text,p_disciplines text[],p_student_range text,p_contact_email text) returns uuid language plpgsql security invoker set search_path='' as $$
declare aid uuid;
begin
 if p_disciplines is null or cardinality(p_disciplines) not between 1 and 25 or exists(select 1 from unnest(p_disciplines) d where d is null or length(btrim(d)) not between 1 and 100) then
  raise exception 'Invalid disciplines' using errcode='22023';
 end if;
 insert into public.academies(name,created_by,country,city,discipline,disciplines,student_range,contact_email)
 values(p_name,p_user,p_country,p_city,p_disciplines[1],p_disciplines,p_student_range,p_contact_email) returning id into aid;
 insert into public.academy_members values(aid,p_user,'owner');
 return aid;
end $$;
revoke all on function public.crm_create_academy(uuid,text,text,text,text[],text,text) from public,anon,authenticated;
grant execute on function public.crm_create_academy(uuid,text,text,text,text[],text,text) to service_role;
-- Retain compatibility with the previous release and existing consumers.
create or replace function public.crm_create_academy(p_user uuid,p_name text,p_country text,p_city text,p_discipline text,p_student_range text,p_contact_email text) returns uuid language sql security invoker set search_path='' as $$
 select public.crm_create_academy(p_user,p_name,p_country,p_city,array[p_discipline],p_student_range,p_contact_email);
$$;
notify pgrst, 'reload schema';
commit;
