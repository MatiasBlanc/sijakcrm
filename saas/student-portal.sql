-- Explicit grants: only academy managers can link a verified account to a student.
create table if not exists crm_private.student_access (
 academy_id uuid not null, student_id uuid not null, user_id uuid not null references auth.users(id) on delete cascade,
 granted_at timestamptz not null default now(), primary key (academy_id,student_id),
 foreign key (academy_id,student_id) references public.crm_students(academy_id,id) on delete cascade
);
alter table crm_private.student_access enable row level security;
revoke all on crm_private.student_access from public,anon,authenticated;
create index if not exists student_access_user_idx on crm_private.student_access(user_id);
create or replace function public.crm_discover_academies(p_query text default '')
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]'::jsonb) from (
 select p.slug,a.name,a.city,a.country,a.disciplines,left(p.description,180) description
 from public.crm_portal_profiles p join public.academies a on a.id=p.academy_id
 where p.published and (a.paid_until>now() or a.created_at+interval '720 hours'>now())
 and (length(trim(coalesce(p_query,'')))=0 or position(lower(left(trim(p_query),80)) in lower(concat_ws(' ',a.name,a.city,array_to_string(a.disciplines,' '))))>0)
 order by a.name,p.slug limit 50
 ) x
$$;
revoke all on function public.crm_discover_academies(text) from public;
grant execute on function public.crm_discover_academies(text) to anon,authenticated;
create or replace function public.crm_student_portal(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); mail text; aid uuid; sid uuid; cid uuid; target uuid; student public.crm_students%rowtype;
 session public.crm_classes%rowtype; result jsonb;
begin
 select lower(email) into mail from auth.users where id=uid and email_confirmed_at is not null;
 if uid is null or mail is null then return jsonb_build_object('error','Inicia sesión y verifica tu correo.'); end if;
 if p_action in ('grant','revoke') then
  aid:=(p_data->>'academy_id')::uuid; sid:=(p_data->>'student_id')::uuid;
  if not exists(select 1 from public.academy_members where academy_id=aid and user_id=uid and role in ('owner','admin')) then return jsonb_build_object('error','Sin permiso.'); end if;
  select * into student from public.crm_students where academy_id=aid and id=sid;
  if not found then return jsonb_build_object('error','Alumno no encontrado.'); end if;
  if p_action='revoke' then delete from crm_private.student_access where academy_id=aid and student_id=sid; return jsonb_build_object('ok',true); end if;
  select id into target from auth.users where lower(email)=lower(student.email) and email_confirmed_at is not null;
  if target is null then return jsonb_build_object('error','El alumno o apoderado debe crear una cuenta con el correo de la ficha y verificarla primero.'); end if;
  insert into crm_private.student_access(academy_id,student_id,user_id) values(aid,sid,target)
  on conflict(academy_id,student_id) do update set user_id=excluded.user_id,granted_at=now();
  return jsonb_build_object('ok',true);
 end if;
 if p_action='my' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'academy_id',a.id,'academy',a.name,'name',s.name,'belt_grades',s.belt_grades,
     'disciplines',a.disciplines,'active',(a.paid_until>now() or a.created_at+interval '720 hours'>now()),
     'dues',(select coalesce(jsonb_agg(d),'[]'::jsonb) from (select id,amount,due_on,status,method,paid_at,concept from crm_private.dues where academy_id=a.id and student_id=s.id and status in ('pending','paid') order by due_on desc limit 100) d),
     'balance',(select coalesce(sum(amount),0) from crm_private.dues where academy_id=a.id and student_id=s.id and status='pending'),
     'classes',(select coalesce(jsonb_agg(c),'[]'::jsonb) from (select c.id,c.name,c.starts_at,exists(select 1 from public.crm_bookings b where b.class_id=c.id and b.student_id=s.id) booked,greatest(0,c.capacity-(select count(*) from public.crm_bookings b where b.class_id=c.id)) available from public.crm_classes c where c.academy_id=a.id and c.starts_at>now() and c.starts_at<=now()+interval '30 days' order by c.starts_at limit 50)c)
     ) order by a.name,s.name),'[]'::jsonb)
    from crm_private.student_access sa join public.crm_students s on (s.academy_id,s.id)=(sa.academy_id,sa.student_id) join public.academies a on a.id=sa.academy_id where sa.user_id=uid and lower(s.email)=mail);
 end if;
 if p_action in ('book','cancel') then
  aid:=(p_data->>'academy_id')::uuid;sid:=(p_data->>'student_id')::uuid;cid:=(p_data->>'class_id')::uuid;
  if not exists(select 1 from crm_private.student_access sa join public.crm_students s on (s.academy_id,s.id)=(sa.academy_id,sa.student_id) join public.academies a on a.id=sa.academy_id where sa.academy_id=aid and sa.student_id=sid and sa.user_id=uid and lower(s.email)=mail and (a.paid_until>now() or a.created_at+interval '720 hours'>now())) then return jsonb_build_object('error','Sin acceso vigente.'); end if;
  select * into session from public.crm_classes where academy_id=aid and id=cid and starts_at>now() and starts_at<=now()+interval '30 days' for update;
  if not found then return jsonb_build_object('error','Clase no disponible.'); end if;
  if p_action='cancel' then delete from public.crm_bookings where academy_id=aid and class_id=cid and student_id=sid and attendance_status='unmarked';
  else
   if not exists(select 1 from public.crm_bookings where class_id=cid and student_id=sid) then
    if (select count(*) from public.crm_bookings where class_id=cid)>=session.capacity then return jsonb_build_object('error','Sin cupos.'); end if;
    insert into public.crm_bookings(academy_id,class_id,student_id) values(aid,cid,sid);
   end if;
  end if;
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('error','Acción inválida.');
exception when invalid_text_representation then return jsonb_build_object('error','Solicitud inválida.');
end $$;
revoke all on function public.crm_student_portal(text,jsonb) from public,anon;
grant execute on function public.crm_student_portal(text,jsonb) to authenticated;
