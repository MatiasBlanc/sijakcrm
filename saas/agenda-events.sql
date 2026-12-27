-- Independent academy events; never treated as bookable classes.
begin;
create table public.crm_events (
 id uuid primary key default gen_random_uuid(),
 academy_id uuid not null references public.academies(id) on delete cascade,
 name text not null check (length(btrim(name)) between 2 and 120),
 event_type text not null check (event_type in ('championship','exam','seminar')),
 starts_at timestamptz not null check (isfinite(starts_at)),
 location text not null default '' check (length(location)<=200),
 created_at timestamptz not null default now()
);
create index crm_events_academy_date on public.crm_events(academy_id,starts_at);
alter table public.crm_events enable row level security;
revoke all on public.crm_events from public,anon,authenticated;
grant select,insert on public.crm_events to authenticated;
grant update(name,event_type,starts_at,location) on public.crm_events to authenticated;
create policy events_read on public.crm_events for select to authenticated
 using (exists(select 1 from public.academy_members m where m.academy_id=crm_events.academy_id and m.user_id=(select auth.uid())));
create policy events_insert on public.crm_events for insert to authenticated
 with check (exists(select 1 from public.academy_members m join public.academies a on a.id=m.academy_id where m.academy_id=crm_events.academy_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin') and (a.paid_until>now() or a.created_at+interval '30 days'>now())));
create policy events_update on public.crm_events for update to authenticated
 using (exists(select 1 from public.academy_members m join public.academies a on a.id=m.academy_id where m.academy_id=crm_events.academy_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin') and (a.paid_until>now() or a.created_at+interval '30 days'>now())))
 with check (exists(select 1 from public.academy_members m join public.academies a on a.id=m.academy_id where m.academy_id=crm_events.academy_id and m.user_id=(select auth.uid()) and m.role in ('owner','admin') and (a.paid_until>now() or a.created_at+interval '30 days'>now())));
create function public.crm_agenda_events(p_action text,p_data jsonb) returns jsonb
 language plpgsql security invoker set search_path='' as $$
declare aid uuid := (p_data->>'academy_id')::uuid; eid uuid; result jsonb;
begin
 if not exists(select 1 from public.academy_members where academy_id=aid and user_id=auth.uid()) then
   return jsonb_build_object('error','Sin acceso');
 end if;
 if p_action='list' then
   select coalesce(jsonb_agg(to_jsonb(e) order by e.starts_at),'[]'::jsonb) into result from public.crm_events e where e.academy_id=aid;
   return result;
 end if;
 if not exists(select 1 from public.academy_members m join public.academies a on a.id=m.academy_id where m.academy_id=aid and m.user_id=auth.uid() and m.role in ('owner','admin') and (a.paid_until>now() or a.created_at+interval '30 days'>now())) then
   return jsonb_build_object('error','Sin permiso para gestionar eventos');
 end if;
 if p_action='create' then
   insert into public.crm_events(academy_id,name,event_type,starts_at,location)
   values(aid,btrim(p_data->>'name'),p_data->>'event_type',(p_data->>'starts_at')::timestamptz,coalesce(p_data->>'location','')) returning id into eid;
 elsif p_action='edit' then
   update public.crm_events set name=btrim(p_data->>'name'),event_type=p_data->>'event_type',starts_at=(p_data->>'starts_at')::timestamptz,location=coalesce(p_data->>'location','')
   where academy_id=aid and id=(p_data->>'id')::uuid returning id into eid;
 else return jsonb_build_object('error','Acción inválida');
 end if;
 if eid is null then return jsonb_build_object('error','Evento no encontrado'); end if;
 return jsonb_build_object('id',eid);
end $$;
revoke all on function public.crm_agenda_events(text,jsonb) from public,anon,authenticated;
grant execute on function public.crm_agenda_events(text,jsonb) to authenticated;
commit;
