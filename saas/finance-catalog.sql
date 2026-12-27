-- Reusable one-off charges and atomic assignment to multiple students.
begin;
create table crm_private.charge_templates (
 id uuid primary key default gen_random_uuid(),
 academy_id uuid not null references public.academies(id) on delete cascade,
 name text not null check(char_length(trim(name)) between 2 and 120),
 amount integer not null check(amount between 1 and 10000000),
 created_by uuid not null references auth.users(id),
 unique(academy_id,id)
);
alter table crm_private.charge_templates enable row level security;
revoke all on crm_private.charge_templates from public,anon,authenticated;
create unique index charge_template_name on crm_private.charge_templates(academy_id,lower(trim(name)));
alter table crm_private.dues add column charge_template_id uuid, add column concept text,
 add foreign key(academy_id,charge_template_id) references crm_private.charge_templates(academy_id,id);
create unique index due_template_once on crm_private.dues(academy_id,student_id,charge_template_id,due_on) where charge_template_id is not null and status<>'cancelled';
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
   select d.id into existing_id from crm_private.dues d where d.academy_id=aid and d.student_id=a.student_id and period=date_trunc('month',a.first_due::timestamp)::date and d.billing_month is null and d.charge_template_id is null and d.status<>'cancelled' and d.amount=a.amount and d.due_on>=period and d.due_on<=last_day order by d.due_on,d.id limit 1;
   if existing_id is not null then
    update crm_private.dues set assignment_id=a.id,billing_month=period where id=existing_id;
   else
    insert into crm_private.dues(academy_id,student_id,amount,due_on,created_by,assignment_id,billing_month)
    values(aid,a.student_id,a.amount,due,a.created_by,a.id,period) on conflict do nothing;
   end if;
  end loop;
 end loop;
end $function$
;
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
 if p_action='assign' then
  pid:=(p_data->>'plan_id')::uuid;first_date:=(p_data->>'first_due')::date;
  if first_date is null or first_date<today or first_date>=(date_trunc('month',today::timestamp)+interval '2 months')::date then return jsonb_build_object('error','Selecciona una fecha de este mes o del próximo.');end if;
  if not exists(select 1 from public.crm_students s where s.academy_id=aid and s.id=sid) then return jsonb_build_object('error','Alumno no encontrado.');end if;
  select * into p from public.crm_plans where academy_id=aid and id=pid and active;
  if not found then return jsonb_build_object('error','Plan no disponible.');end if;
  if exists(select 1 from crm_private.plan_assignments where academy_id=aid and student_id=sid and ended_at is null) then return jsonb_build_object('error','El alumno ya tiene un plan. Finalízalo antes de asignar otro.');end if;
  if exists(select 1 from public.crm_subscriptions s where s.academy_id=aid and s.student_id=sid and s.kind='student' and s.status not in ('cancelled','failed')) then return jsonb_build_object('error','El alumno ya tiene un cobro automático de Mercado Pago.');end if;
  if exists(select 1 from crm_private.dues d where d.academy_id=aid and d.student_id=sid and d.status<>'cancelled' and d.charge_template_id is null and date_trunc('month',d.due_on::timestamp)=date_trunc('month',first_date::timestamp) and (d.billing_month is not null or d.amount<>p.price)) then return jsonb_build_object('error','Ya existe una cuota distinta o un plan para ese mes. Comienza el próximo mes.');end if;
  insert into crm_private.plan_assignments(academy_id,student_id,plan_id,amount,plan_name,first_due,created_by) values(aid,sid,pid,p.price,p.name,first_date,actor) returning id into result;
  perform crm_private.sync_monthly_dues(aid,today);
 elsif p_action='stop' then
  perform crm_private.sync_monthly_dues(aid,today);
  update crm_private.plan_assignments set ended_at=now() where academy_id=aid and student_id=sid and ended_at is null returning id into result;
 else return jsonb_build_object('error','Acción inválida.');end if;
 if result is null then return jsonb_build_object('error','Plan no encontrado.');end if;
 return jsonb_build_object('id',result);
end $function$
;
create or replace function crm_private.finance_catalog_action(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); aid uuid:=(p_data->>'academy_id')::uuid; tid uuid; sid uuid; ids uuid[]; due date; amt integer; label text; t crm_private.charge_templates%rowtype; v jsonb; assigned integer:=0;
begin
 if actor is null or not exists(select 1 from public.academy_members m where m.academy_id=aid and m.user_id=actor and m.role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso a facturación.'); end if;
 if not exists(select 1 from public.academies a where a.id=aid and (a.paid_until>now() or a.created_at+interval '30 days'>now())) then return jsonb_build_object('error','Necesitas una membresía vigente.'); end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(aid::text,91));
 if p_action='create' then
  label:=trim(p_data->>'name'); amt:=(p_data->>'amount')::integer;
  if label is null or char_length(label) not between 2 and 120 or amt is null or amt not between 1 and 10000000 then return jsonb_build_object('error','Revisa el nombre y monto.'); end if;
  if exists(select 1 from crm_private.charge_templates c where c.academy_id=aid and lower(trim(c.name))=lower(label)) then return jsonb_build_object('error','Ya existe un cobro con ese nombre.'); end if;
  insert into crm_private.charge_templates(academy_id,name,amount,created_by) values(aid,label,amt,actor) returning id into tid;
  return jsonb_build_object('id',tid);
 end if;
 if p_action not in ('assign-plan','assign-charge') or jsonb_typeof(p_data->'ids') is distinct from 'array' then return jsonb_build_object('error','Solicitud inválida.');end if;
 select array_agg(distinct x::uuid) into ids from jsonb_array_elements_text(p_data->'ids') x;
 if coalesce(cardinality(ids),0) not between 1 and 200 or cardinality(ids)<>jsonb_array_length(p_data->'ids') or exists(select 1 from unnest(ids) x where not exists(select 1 from public.crm_students s where s.academy_id=aid and s.id=x)) then return jsonb_build_object('error','Selecciona entre 1 y 200 alumnos de tu academia.');end if;
 tid:=(p_data->>'item_id')::uuid; due:=(p_data->>'due_on')::date;
 if due is null then return jsonb_build_object('error','Selecciona un vencimiento.');end if;
 if p_action='assign-charge' then
  select * into t from crm_private.charge_templates where academy_id=aid and id=tid;
  if not found then return jsonb_build_object('error','Cobro no disponible.');end if;
  insert into crm_private.dues(academy_id,student_id,amount,due_on,created_by,charge_template_id,concept)
   select aid,x,t.amount,due,actor,tid,t.name from unnest(ids) x on conflict do nothing;
  get diagnostics assigned=row_count;
 else
  foreach sid in array ids loop
   v:=crm_private.monthly_billing_action('assign',jsonb_build_object('academy_id',aid,'student_id',sid,'plan_id',tid,'first_due',due));
   if v ? 'error' then raise exception '%', v->>'error' using errcode='P0001';end if;
   assigned:=assigned+1;
  end loop;
 end if;
 return jsonb_build_object('assigned',assigned,'skipped',cardinality(ids)-assigned);
exception when raise_exception then return jsonb_build_object('error',SQLERRM);
end $$;
revoke all on function crm_private.finance_catalog_action(text,jsonb) from public,anon;
grant execute on function crm_private.finance_catalog_action(text,jsonb) to authenticated;
create or replace function public.crm_finance_catalog(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$ select crm_private.finance_catalog_action(p_action,p_data) $$;
revoke all on function public.crm_finance_catalog(text,jsonb) from public,anon;
grant execute on function public.crm_finance_catalog(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;

