begin;
create table if not exists crm_private.dues (
 id uuid primary key default gen_random_uuid(),
 academy_id uuid not null references public.academies(id) on delete cascade,
 student_id uuid not null,
 amount integer not null check(amount between 1 and 10000000),
 due_on date not null,
 status text not null default 'pending' check(status in ('pending','paid','cancelled')),
 method text check(method in ('cash','transfer','other')),
 paid_at timestamptz,
 created_at timestamptz not null default now(),
 created_by uuid not null references auth.users(id),
 paid_by uuid references auth.users(id),
 foreign key(academy_id,student_id) references public.crm_students(academy_id,id),
 check ((status='paid')=(paid_at is not null and method is not null and paid_by is not null))
);
alter table crm_private.dues enable row level security;
revoke all on crm_private.dues from public,anon,authenticated;
create index if not exists dues_academy_due on crm_private.dues(academy_id,due_on);
create or replace function crm_private.dues_action(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); aid uuid; sid uuid; did uuid; result jsonb; method_value text; amt integer; due date;
begin
 aid:=(p_data->>'academy_id')::uuid;
 if actor is null or not exists(select 1 from public.academy_members m where m.academy_id=aid and m.user_id=actor and m.role in ('owner','admin')) then
  return jsonb_build_object('error','Sin acceso a facturación.');
 end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(d) - 'created_by' - 'paid_by' order by d.due_on,d.created_at),'[]'::jsonb)
   into result from crm_private.dues d where d.academy_id=aid and d.status<>'cancelled';
  return result;
 end if;
 if not exists(select 1 from public.academies a where a.id=aid and (a.paid_until>now() or a.created_at+interval '30 days'>now())) then return jsonb_build_object('error','Necesitas una membresía vigente.'); end if;
 if p_action='create' then
  sid:=(p_data->>'student_id')::uuid; amt:=(p_data->>'amount')::integer; due:=(p_data->>'due_on')::date;
  if amt is null or amt not between 1 and 10000000 or due is null or not exists(select 1 from public.crm_students s where s.academy_id=aid and s.id=sid) then return jsonb_build_object('error','Revisa el alumno, monto y vencimiento.');end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(aid::text||sid::text||due::text,27));
  if exists(select 1 from crm_private.dues d where d.academy_id=aid and d.student_id=sid and d.due_on=due and d.status<>'cancelled') then return jsonb_build_object('error','Ya existe una cuota de ese alumno para esa fecha.');end if;
  insert into crm_private.dues(academy_id,student_id,amount,due_on,created_by) values(aid,sid,amt,due,actor) returning id into did;
  return jsonb_build_object('id',did);
 elsif p_action='pay' then
  method_value:=p_data->>'method';
  if method_value is null or method_value not in ('cash','transfer','other') then return jsonb_build_object('error','Método inválido.');end if;
  update crm_private.dues d set status='paid',method=method_value,paid_at=now(),paid_by=actor where d.academy_id=aid and d.id=(p_data->>'id')::uuid and d.status='pending' returning d.id into did;
 elsif p_action='cancel' then
  update crm_private.dues d set status='cancelled' where d.academy_id=aid and d.id=(p_data->>'id')::uuid and d.status='pending' returning d.id into did;
 else return jsonb_build_object('error','Acción inválida.');end if;
 if did is null then return jsonb_build_object('error','Cuota no disponible.');end if;
 return jsonb_build_object('id',did);
end $$;
revoke all on function crm_private.dues_action(text,jsonb) from public,anon;
grant execute on function crm_private.dues_action(text,jsonb) to authenticated;
create or replace function public.crm_dues(p_action text,p_data jsonb) returns jsonb language sql security invoker set search_path='' as $$ select crm_private.dues_action(p_action,p_data) $$;
revoke all on function public.crm_dues(text,jsonb) from public,anon;
grant execute on function public.crm_dues(text,jsonb) to authenticated;
commit;
