-- Monthly academy dues, separate from actual Mercado Pago debits.
begin;
create table if not exists crm_private.plan_assignments (
 id uuid primary key default gen_random_uuid(),
 academy_id uuid not null references public.academies(id) on delete cascade,
 student_id uuid not null, plan_id uuid not null,
 amount integer not null check(amount between 1 and 10000000),
 plan_name text not null, first_due date not null,
 created_by uuid not null references auth.users(id),
 ended_at timestamptz,
 foreign key(academy_id,student_id) references public.crm_students(academy_id,id),
 foreign key(academy_id,plan_id) references public.crm_plans(academy_id,id)
);
alter table crm_private.plan_assignments enable row level security;
revoke all on crm_private.plan_assignments from public,anon,authenticated;
create unique index if not exists plan_assignment_active on crm_private.plan_assignments(academy_id,student_id) where ended_at is null;
alter table crm_private.dues add column if not exists assignment_id uuid references crm_private.plan_assignments(id);
alter table crm_private.dues add column if not exists billing_month date;
create unique index if not exists due_student_month on crm_private.dues(academy_id,student_id,billing_month) where billing_month is not null;
-- Called only by the authenticated, checked wrapper or scheduled database job.
create or replace function crm_private.sync_monthly_dues(aid uuid, today date) returns void
language plpgsql security invoker set search_path='' as $$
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
   select d.id into existing_id from crm_private.dues d where d.academy_id=aid and d.student_id=a.student_id and period=date_trunc('month',a.first_due::timestamp)::date and d.billing_month is null and d.status<>'cancelled' and d.amount=a.amount and d.due_on>=period and d.due_on<=last_day order by d.due_on,d.id limit 1;
   if existing_id is not null then
    update crm_private.dues set assignment_id=a.id,billing_month=period where id=existing_id;
   else
    insert into crm_private.dues(academy_id,student_id,amount,due_on,created_by,assignment_id,billing_month)
    values(aid,a.student_id,a.amount,due,a.created_by,a.id,period) on conflict do nothing;
   end if;
  end loop;
 end loop;
end $$;
revoke all on function crm_private.sync_monthly_dues(uuid,date) from public,anon,authenticated;
create or replace function crm_private.monthly_billing_action(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); aid uuid; sid uuid; pid uuid; first_date date; today date:=(now() at time zone 'America/Santiago')::date; p public.crm_plans%rowtype; result uuid;
begin
 aid:=(p_data->>'academy_id')::uuid;
 if actor is null or not exists(select 1 from public.academy_members m where m.academy_id=aid and m.user_id=actor and m.role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso a facturación.');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(aid::text,91));
 if p_action='list' then
  perform crm_private.sync_monthly_dues(aid,today);
  return jsonb_build_object('dues',(select coalesce(jsonb_agg(to_jsonb(d)-'created_by'-'paid_by' order by d.due_on desc),'[]'::jsonb) from crm_private.dues d where d.academy_id=aid and d.status<>'cancelled'),'assignments',(select coalesce(jsonb_agg(to_jsonb(s)-'created_by'),'[]'::jsonb) from crm_private.plan_assignments s where s.academy_id=aid and s.ended_at is null));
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
  if exists(select 1 from crm_private.dues d where d.academy_id=aid and d.student_id=sid and d.status<>'cancelled' and date_trunc('month',d.due_on::timestamp)=date_trunc('month',first_date::timestamp) and (d.billing_month is not null or d.amount<>p.price)) then return jsonb_build_object('error','Ya existe una cuota distinta o un plan para ese mes. Comienza el próximo mes.');end if;
  insert into crm_private.plan_assignments(academy_id,student_id,plan_id,amount,plan_name,first_due,created_by) values(aid,sid,pid,p.price,p.name,first_date,actor) returning id into result;
  perform crm_private.sync_monthly_dues(aid,today);
 elsif p_action='stop' then
  perform crm_private.sync_monthly_dues(aid,today);
  update crm_private.plan_assignments set ended_at=now() where academy_id=aid and student_id=sid and ended_at is null returning id into result;
 else return jsonb_build_object('error','Acción inválida.');end if;
 if result is null then return jsonb_build_object('error','Plan no encontrado.');end if;
 return jsonb_build_object('id',result);
end $$;
revoke all on function crm_private.monthly_billing_action(text,jsonb) from public,anon;
grant execute on function crm_private.monthly_billing_action(text,jsonb) to authenticated;
create or replace function public.crm_monthly_billing(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$select crm_private.monthly_billing_action(p_action,p_data)$$;
revoke all on function public.crm_monthly_billing(text,jsonb) from public,anon;
grant execute on function public.crm_monthly_billing(text,jsonb) to authenticated;
-- Serialize manual and online assignment creation to prevent double recurring billing.
create or replace function crm_private.guard_online_assignment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.kind='student' and new.status not in ('cancelled','failed') then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.academy_id::text,91));
  if exists(select 1 from crm_private.plan_assignments s where s.academy_id=new.academy_id and s.student_id=new.student_id and s.ended_at is null) then
   raise exception 'El alumno ya tiene un plan mensual asignado.' using errcode='23514';
  end if;
 end if;
 return new;
end $$;
revoke all on function crm_private.guard_online_assignment() from public,anon,authenticated;
create trigger crm_guard_online_assignment before insert or update of status,student_id on public.crm_subscriptions for each row execute function crm_private.guard_online_assignment();
notify pgrst,'reload schema';
commit;
