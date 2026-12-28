-- Preserve the original scheduled charge as the outstanding balance; each partial
-- payment becomes a separately dated paid movement linked to that charge.
alter table crm_private.dues add column if not exists parent_due_id uuid references crm_private.dues(id);
create index if not exists dues_parent_idx on crm_private.dues(parent_due_id);
create or replace function crm_private.register_due_amount(p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); aid uuid:=(p_data->>'academy_id')::uuid; did uuid:=(p_data->>'id')::uuid;
  amt integer:=(p_data->>'amount')::integer; expected integer:=(p_data->>'expected_amount')::integer;
  method_value text:=p_data->>'method'; d crm_private.dues%rowtype; movement uuid;
begin
  if actor is null or not exists(select 1 from public.academy_members m where m.academy_id=aid and m.user_id=actor and m.role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso a facturación.');end if;
  if not exists(select 1 from public.academies a where a.id=aid and (a.paid_until>now() or a.created_at+interval '30 days'>now())) then return jsonb_build_object('error','Necesitas una membresía vigente.');end if;
  if amt is null or expected is null or amt<1 or expected<amt or method_value is null or method_value not in ('cash','transfer','other') then return jsonb_build_object('error','Monto o método inválido.');end if;
  select * into d from crm_private.dues where id=did and academy_id=aid and status='pending' and parent_due_id is null for update;
  if not found or d.amount<>expected then return jsonb_build_object('error','El saldo cambió. Actualiza y vuelve a intentar.');end if;
  if amt=d.amount then
    update crm_private.dues set status='paid',method=method_value,paid_at=now(),paid_by=actor where id=did;
    movement:=did;
  else
    update crm_private.dues set amount=d.amount-amt where id=did;
    insert into crm_private.dues(academy_id,student_id,amount,due_on,status,method,paid_at,created_by,paid_by,concept,parent_due_id)
    values(aid,d.student_id,amt,d.due_on,'paid',method_value,now(),actor,actor,d.concept,did) returning id into movement;
  end if;
  return jsonb_build_object('id',movement,'remaining',d.amount-amt);
end $$;
revoke all on function crm_private.register_due_amount(jsonb) from public,anon;
grant execute on function crm_private.register_due_amount(jsonb) to authenticated;
create or replace function public.crm_register_due_amount(p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
select crm_private.register_due_amount(p_data)
$$;
revoke all on function public.crm_register_due_amount(text,jsonb) from public,anon;
grant execute on function public.crm_register_due_amount(text,jsonb) to authenticated;

-- Use the authenticated RPC for session mutations rather than proxy table PATCH.
create or replace function crm_private.class_session_update(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); aid uuid:=(p_data->>'academy_id')::uuid; cid uuid:=(p_data->>'class_id')::uuid;
sid uuid; state text; tags text[]; n integer;
begin
  if actor is null or not exists(select 1 from public.academy_members m where m.academy_id=aid and m.user_id=actor and m.role in ('owner','admin','instructor')) then return jsonb_build_object('error','Sin permiso para gestionar la clase.');end if;
  if not exists(select 1 from public.academies a where a.id=aid and (a.paid_until>now() or a.created_at+interval '30 days'>now())) then return jsonb_build_object('error','Necesitas una membresía vigente.');end if;
  if not exists(select 1 from public.crm_classes c where c.id=cid and c.academy_id=aid) then return jsonb_build_object('error','Clase no disponible.');end if;
  if p_action='attendance-all' then
    update public.crm_bookings set attendance_status='present' where academy_id=aid and class_id=cid and attendance_status<>'present';
  elsif p_action='attendance' then
    sid:=(p_data->>'student_id')::uuid; state:=p_data->>'status';
    if state is null or state not in ('present','absent','unmarked') then return jsonb_build_object('error','Asistencia inválida.');end if;
    update public.crm_bookings set attendance_status=state where academy_id=aid and class_id=cid and student_id=sid;
    if not found then return jsonb_build_object('error','Alumno no inscrito.');end if;
  elsif p_action='notes' then
    if jsonb_typeof(p_data->'notes') is distinct from 'string' or length(p_data->>'notes')>5000 or jsonb_typeof(p_data->'tags') is distinct from 'array' then return jsonb_build_object('error','Revisa las notas y etiquetas.');end if;
    select coalesce(array_agg(value),'{}') into tags from jsonb_array_elements_text(p_data->'tags');
    if cardinality(tags)>4 or array_position(tags,null) is not null or not tags <@ array['Tul','Combate','Físico','Defensa']::text[] or cardinality(tags)<>(select count(distinct t) from unnest(tags) t) then return jsonb_build_object('error','Etiquetas inválidas.');end if;
    update public.crm_classes set session_notes=trim(p_data->>'notes'),session_tags=tags where id=cid and academy_id=aid;
  else return jsonb_build_object('error','Acción inválida.');end if;
  get diagnostics n=row_count;
  return jsonb_build_object('ok',true,'updated',n);
end $$;
revoke all on function crm_private.class_session_update(text,jsonb) from public,anon;
grant execute on function crm_private.class_session_update(text,jsonb) to authenticated;
create or replace function public.crm_class_session(p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select crm_private.class_session_update(p_action,p_data) $$;
revoke all on function public.crm_class_session(text,jsonb) from public,anon;
grant execute on function public.crm_class_session(text,jsonb) to authenticated;

-- Exclude partial-payment movements when detecting existing monthly charges.
CREATE OR REPLACE FUNCTION crm_private.sync_monthly_dues(aid uuid, today date)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare a record; period date; last_day date; due date; existing_id uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(aid::text,91));
 if not exists(select 1 from public.academies x where x.id=aid and (x.paid_until>now() or x.created_at+interval '30 days'>now())) then return;end if;
 for a in select * from crm_private.plan_assignments where academy_id=aid and ended_at is null loop
  if exists(select 1 from public.crm_subscriptions s where s.academy_id=aid and s.student_id=a.student_id and s.kind='student' and s.status not in ('cancelled','failed')) then continue;end if;
  for period in select gs::date from generate_series(date_trunc('month',a.first_due::timestamp),date_trunc('month',today::timestamp),interval '1 month') gs loop
   if exists(select 1 from crm_private.dues d where d.academy_id=aid and d.student_id=a.student_id and d.billing_month=period) then continue;end if;
   last_day:=(period+interval '1 month -1 day')::date;
   due:=least(period+(extract(day from a.first_due)::int-1),last_day);
   -- Reuse the existing matching monthly charge rather than duplicate it.
   select d.id into existing_id from crm_private.dues d where d.academy_id=aid and d.student_id=a.student_id and period=date_trunc('month',a.first_due::timestamp)::date and d.billing_month is null and d.parent_due_id is null and d.charge_template_id is null and d.status<>'cancelled' and d.amount=a.amount and d.due_on>=period and d.due_on<=last_day order by d.due_on,d.id limit 1;
   if existing_id is not null then
    update crm_private.dues set assignment_id=a.id,billing_month=period where id=existing_id;
   else
    insert into crm_private.dues(academy_id,student_id,amount,due_on,created_by,assignment_id,billing_month)
    values(aid,a.student_id,a.amount,due,a.created_by,a.id,period) on conflict do nothing;
   end if;
  end loop;
 end loop;
end $function$;
CREATE OR REPLACE FUNCTION crm_private.monthly_billing_action(p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); aid uuid; sid uuid; pid uuid; first_date date; today date:=(now() at time zone 'America/Santiago')::date; p public.crm_plans%rowtype; result uuid;
begin
 aid:=(p_data->>'academy_id')::uuid;
 if actor is null or not exists(select 1 from public.academy_members m where m.academy_id=aid and m.user_id=actor and m.role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso a facturación.');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(aid::text,91));
 if p_action='list' then
  perform crm_private.sync_monthly_dues(aid,today);
  return jsonb_build_object('dues',(select coalesce(jsonb_agg(to_jsonb(d)-'created_by'-'paid_by' order by d.due_on desc),'[]'::jsonb) from crm_private.dues d where d.academy_id=aid and d.status<>'cancelled'),'charge_templates',(select coalesce(jsonb_agg(to_jsonb(t)-'created_by' order by t.name),'[]'::jsonb) from crm_private.charge_templates t where t.academy_id=aid),'assignments',(select coalesce(jsonb_agg(to_jsonb(s)-'created_by'),'[]'::jsonb) from crm_private.plan_assignments s where s.academy_id=aid and s.ended_at is null));
 end if;
 if not exists(select 1 from public.academies x where x.id=aid and (x.paid_until>now() or x.created_at+interval '30 days'>now())) then return jsonb_build_object('error','Necesitas una membresía vigente.');end if;
 sid:=(p_data->>'student_id')::uuid;
 if p_action='change' then
  if (p_data->>'first_due')::date < (date_trunc('month',today::timestamp)+interval '1 month')::date then return jsonb_build_object('error','Comienza el próximo mes.');end if;
  declare changed jsonb; stopped jsonb;
  begin
    stopped:=crm_private.monthly_billing_action('stop',p_data);
    if stopped ? 'error' then raise exception using message=stopped->>'error';end if;
    changed:=crm_private.monthly_billing_action('assign',p_data);
    if changed ? 'error' then raise exception using message=changed->>'error';end if;
    return changed;
  exception when raise_exception then return jsonb_build_object('error',sqlerrm);
  end;
 elsif p_action='assign' then
  pid:=(p_data->>'plan_id')::uuid;first_date:=(p_data->>'first_due')::date;
  if first_date is null or first_date<today or first_date>=(date_trunc('month',today::timestamp)+interval '2 months')::date then return jsonb_build_object('error','Selecciona una fecha de este mes o del próximo.');end if;
  if not exists(select 1 from public.crm_students s where s.academy_id=aid and s.id=sid) then return jsonb_build_object('error','Alumno no encontrado.');end if;
  select * into p from public.crm_plans where academy_id=aid and id=pid and active;
  if not found then return jsonb_build_object('error','Plan no disponible.');end if;
  if exists(select 1 from crm_private.plan_assignments where academy_id=aid and student_id=sid and ended_at is null) then return jsonb_build_object('error','El alumno ya tiene un plan. Finalízalo antes de asignar otro.');end if;
  if exists(select 1 from public.crm_subscriptions s where s.academy_id=aid and s.student_id=sid and s.kind='student' and s.status not in ('cancelled','failed')) then return jsonb_build_object('error','El alumno ya tiene un cobro automático de Mercado Pago.');end if;
  if exists(select 1 from crm_private.dues d where d.academy_id=aid and d.student_id=sid and d.status<>'cancelled' and d.parent_due_id is null and d.charge_template_id is null and date_trunc('month',d.due_on::timestamp)=date_trunc('month',first_date::timestamp) and (d.billing_month is not null or d.amount<>p.price)) then return jsonb_build_object('error','Ya existe una cuota distinta o un plan para ese mes. Comienza el próximo mes.');end if;
  insert into crm_private.plan_assignments(academy_id,student_id,plan_id,amount,plan_name,first_due,created_by) values(aid,sid,pid,p.price,p.name,first_date,actor) returning id into result;
  perform crm_private.sync_monthly_dues(aid,today);
 elsif p_action='stop' then
  perform crm_private.sync_monthly_dues(aid,today);
  update crm_private.plan_assignments set ended_at=now() where academy_id=aid and student_id=sid and ended_at is null returning id into result;
 else return jsonb_build_object('error','Acción inválida.');end if;
 if result is null then return jsonb_build_object('error','Plan no encontrado.');end if;
 return jsonb_build_object('id',result);
end $function$;
notify pgrst,'reload schema';
