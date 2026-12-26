-- Owner/admin-only operations; no external charge or email dispatch.
begin;
create or replace function crm_private.bulk_operations(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); aid uuid; ids uuid[]; method_value text; n integer; expected integer; item jsonb; rows jsonb; nm text; em text; ph text; born date; created integer:=0; skipped integer:=0; today date:=(now() at time zone 'America/Santiago')::date;
begin
 aid:=(p_data->>'academy_id')::uuid;
 if actor is null or not exists(select 1 from public.academy_members m where m.academy_id=aid and m.user_id=actor and m.role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso.');end if;
 if not exists(select 1 from public.academies a where a.id=aid and (a.paid_until>now() or a.created_at+interval '30 days'>now())) then return jsonb_build_object('error','Necesitas una membresía vigente.');end if;
 if p_action='pay' then
  method_value:=p_data->>'method';
  if method_value is null or method_value not in ('cash','transfer','other') or jsonb_typeof(p_data->'ids') is distinct from 'array' then return jsonb_build_object('error','Selecciona cuotas y método de pago.');end if;
  expected:=jsonb_array_length(p_data->'ids');
  if expected not between 1 and 200 then return jsonb_build_object('error','Selecciona entre 1 y 200 cuotas.');end if;
  select array_agg(distinct value::uuid) into ids from jsonb_array_elements_text(p_data->'ids');
  if cardinality(ids)<>expected or array_position(ids,null) is not null then return jsonb_build_object('error','Selección inválida.');end if;
  -- Lock matching rows in a deterministic order; all-or-nothing for stale or foreign IDs.
  perform d.id from crm_private.dues d where d.academy_id=aid and d.id=any(ids) and d.status='pending' order by d.id for update;
  get diagnostics n=row_count;
  if n<>expected then return jsonb_build_object('error','Alguna cuota ya no está pendiente. Actualiza y vuelve a seleccionar.');end if;
  update crm_private.dues d set status='paid',method=method_value,paid_at=now(),paid_by=actor where d.academy_id=aid and d.id=any(ids) and d.status='pending';
  get diagnostics n=row_count;
  return jsonb_build_object('registered',n);
 elsif p_action='import' then
  rows:=p_data->'students';
  if jsonb_typeof(rows) is distinct from 'array' then return jsonb_build_object('error','Archivo inválido.');end if;
  if jsonb_array_length(rows) not between 1 and 200 then return jsonb_build_object('error','Importa entre 1 y 200 alumnos por vez.');end if;
  -- Validate all records before any inserts; the worker also validates and normalizes.
  for item in select value from jsonb_array_elements(rows) loop
   nm:=trim(coalesce(item->>'name',''));em:=lower(trim(coalesce(item->>'email','')));ph:=trim(coalesce(item->>'phone',''));born:=nullif(item->>'birth_date','')::date;
   if length(nm) not between 2 and 120 or length(em) not between 3 and 254 or em !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(ph)>30 or born>today then return jsonb_build_object('error','Revisa los datos de todos los alumnos.');end if;
  end loop;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(aid::text,92));
  for item in select value from jsonb_array_elements(rows) loop
   nm:=trim(item->>'name');em:=lower(trim(item->>'email'));ph:=trim(coalesce(item->>'phone',''));born:=nullif(item->>'birth_date','')::date;
   -- Shared family emails are permitted; skip only same normalized name AND email.
   if exists(select 1 from public.crm_students s where s.academy_id=aid and lower(trim(s.name))=lower(nm) and lower(trim(s.email))=em) then skipped:=skipped+1;continue;end if;
   insert into public.crm_students(academy_id,name,email,phone,birth_date) values(aid,nm,em,ph,born);
   created:=created+1;
  end loop;
  return jsonb_build_object('created',created,'skipped',skipped);
 else return jsonb_build_object('error','Acción inválida.');end if;
end $$;
revoke all on function crm_private.bulk_operations(text,jsonb) from public,anon;
grant execute on function crm_private.bulk_operations(text,jsonb) to authenticated;
create or replace function public.crm_bulk_operations(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$select crm_private.bulk_operations(p_action,p_data)$$;
revoke all on function public.crm_bulk_operations(text,jsonb) from public,anon;
grant execute on function public.crm_bulk_operations(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
