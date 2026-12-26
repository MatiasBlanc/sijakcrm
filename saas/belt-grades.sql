-- Additive migration: discipline-specific rank catalogs and student ranks.
begin;
alter table public.academies add column if not exists belt_catalogs jsonb not null default '{}'::jsonb check (jsonb_typeof(belt_catalogs)='object');
alter table public.crm_students add column if not exists belt_grades jsonb not null default '{}'::jsonb check (jsonb_typeof(belt_grades)='object');
create or replace function crm_private.graduations_action(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); aid uuid; sid uuid; role_name text; discipline_name text; rank_name text; ranks jsonb; a public.academies%rowtype; result uuid;
begin
 aid:=(p_data->>'academy_id')::uuid;
 discipline_name:=p_data->>'discipline';
 select m.role into role_name from public.academy_members m where m.academy_id=aid and m.user_id=actor;
 if actor is null or role_name not in ('owner','admin','instructor') or role_name is null then return jsonb_build_object('error','Sin acceso a graduaciones.'); end if;
 -- Serialize changes per academy so catalog and grade updates stay consistent.
 select * into a from public.academies where id=aid for update;
 if not found or discipline_name is null or not (discipline_name=any(case when coalesce(cardinality(a.disciplines),0)>0 then a.disciplines else array[a.discipline] end)) then return jsonb_build_object('error','Disciplina no disponible en esta academia.'); end if;
 if p_action='catalog' then
  if role_name not in ('owner','admin') then return jsonb_build_object('error','Solo administradores pueden configurar cinturones.');end if;
  ranks:=p_data->'ranks';
  if jsonb_typeof(ranks) is distinct from 'array' then return jsonb_build_object('error','Lista de cinturones inválida.');end if;
  if jsonb_array_length(ranks)>60 or exists(select 1 from jsonb_array_elements(ranks) x where jsonb_typeof(x)<>'string' or length(btrim(x#>>'{}')) not between 1 and 80 or (x#>>'{}')<>btrim(x#>>'{}')) or (select count(distinct lower(x#>>'{}')) from jsonb_array_elements(ranks) x)<>jsonb_array_length(ranks) then return jsonb_build_object('error','Usa hasta 60 grados distintos, de 1 a 80 caracteres.');end if;
  update public.academies set belt_catalogs=jsonb_set(belt_catalogs,array[discipline_name],ranks,true) where id=aid;
  return jsonb_build_object('ok',true);
 elsif p_action='grade' then
  if not (coalesce(a.paid_until>now(),false) or a.created_at+interval '30 days'>now()) then return jsonb_build_object('error','Necesitas una membresía vigente.');end if;
  sid:=(p_data->>'student_id')::uuid;
  rank_name:=nullif(btrim(p_data->>'rank'),'');
  if rank_name is not null and length(rank_name)>80 then return jsonb_build_object('error','Graduación inválida.');end if;
  ranks:=a.belt_catalogs->discipline_name;
  if rank_name is not null and ranks is not null and not (ranks ? rank_name) then
   -- Existing ranks remain readable even after a catalog changes.
   if not exists(select 1 from public.crm_students s where s.id=sid and s.academy_id=aid and s.belt_grades->>discipline_name=rank_name) then return jsonb_build_object('error','Selecciona un cinturón del catálogo.');end if;
  end if;
  update public.crm_students set belt_grades=case when rank_name is null then belt_grades-discipline_name else jsonb_set(belt_grades,array[discipline_name],to_jsonb(rank_name),true) end where academy_id=aid and id=sid returning id into result;
  if result is null then return jsonb_build_object('error','Alumno no encontrado.');end if;
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('error','Acción inválida.');
end $$;
revoke all on function crm_private.graduations_action(text,jsonb) from public,anon;
grant execute on function crm_private.graduations_action(text,jsonb) to authenticated;
create or replace function public.crm_graduations(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$ select crm_private.graduations_action(p_action,p_data) $$;
revoke all on function public.crm_graduations(text,jsonb) from public,anon;
grant execute on function public.crm_graduations(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
