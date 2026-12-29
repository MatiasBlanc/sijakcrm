-- Public opt-in directory. Contact numbers are separate from account details.
alter table public.crm_portal_profiles add column if not exists whatsapp text not null default '';
create table crm_private.conversations(
 id uuid primary key default gen_random_uuid(), academy_id uuid not null references public.academies on delete cascade,
 visitor uuid not null references auth.users on delete cascade, stage text not null default 'new' check(stage in ('new','contacted','trial','attended','joined','closed')),
 updated_at timestamptz not null default clock_timestamp(), unique(academy_id,visitor));
create index conversations_recent on crm_private.conversations(academy_id,updated_at desc);
create index conversations_mine on crm_private.conversations(visitor,updated_at desc);
create table crm_private.messages(
 id bigint generated always as identity primary key, thread uuid not null references crm_private.conversations on delete cascade,
 staff boolean not null, sender uuid references auth.users on delete set null, body text not null check(length(body) between 1 and 1200),
 created_at timestamptz not null default clock_timestamp(), seen boolean not null default false, nonce uuid not null, unique(sender,nonce));
create index messages_history on crm_private.messages(thread,id desc);
create index messages_throttle on crm_private.messages(sender,created_at desc);
create table crm_private.academy_ratings(academy_id uuid references public.academies on delete cascade, visitor uuid references auth.users on delete cascade, stars smallint not null check(stars between 1 and 5),primary key(academy_id,visitor));
create table crm_private.class_queue(class_id uuid references public.crm_classes on delete cascade,student_id uuid references public.crm_students on delete cascade, actor uuid not null references auth.users on delete cascade, requested_at timestamptz not null default clock_timestamp(),primary key(class_id,student_id));
alter table crm_private.conversations enable row level security;
alter table crm_private.messages enable row level security;
alter table crm_private.academy_ratings enable row level security;
alter table crm_private.class_queue enable row level security;
revoke all on crm_private.conversations,crm_private.messages,crm_private.academy_ratings,crm_private.class_queue from public,anon,authenticated;

create or replace function crm_private.search_key(t text) returns text language sql immutable set search_path='' as $$
 select regexp_replace(translate(lower(trim(coalesce(t,''))),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','','g')
$$;
create or replace function public.crm_directory(p_data jsonb) returns jsonb language sql stable security definer set search_path='' as $$
 with pub as materialized (
 select p.slug,a.id,a.name,a.city,a.country,a.disciplines,p.address,p.whatsapp,p.show_prices,left(p.description,160) description
 from public.crm_portal_profiles p join public.academies a on a.id=p.academy_id
 where p.published and (a.paid_until>now() or a.created_at+interval '720 hours'>now())
 ), filtered as (
 select * from pub where position(crm_private.search_key(left(p_data->>'city',80)) in crm_private.search_key(city))>0
 and position(crm_private.search_key(left(p_data->>'q',80)) in crm_private.search_key(concat_ws(' ',name,city,array_to_string(disciplines,' '))))>0
 and (coalesce(p_data->>'sport','')='' or p_data->>'sport'=any(disciplines))
 order by name,slug limit 13 offset least(12000,greatest(0,coalesce((p_data->>'page')::int,0)))*12
 )
 select jsonb_build_object('cities',(select jsonb_agg(city) from (select distinct city from pub where trim(city)<>'' order by city limit 500) ci),
 'sports',(select jsonb_agg(d) from (select distinct unnest(disciplines) d from pub order by d limit 200) sp),
 'items',coalesce((select jsonb_agg((to_jsonb(f)-'id'-'show_prices')||jsonb_build_object(
 'price',case when f.show_prices then (select min(price) from public.crm_plans where academy_id=f.id and active) end,
 'next',(select min(c.starts_at) from public.crm_classes c where c.academy_id=f.id and c.starts_at between now() and now()+interval '30 days' and c.capacity>(select count(*) from public.crm_bookings b where b.class_id=c.id)),
 'rating',(select round(avg(stars),1) from crm_private.academy_ratings where academy_id=f.id),
 'votes',(select count(*) from crm_private.academy_ratings where academy_id=f.id)) order by f.name,f.slug) from filtered f),'[]'::jsonb))
$$;
revoke all on function public.crm_directory(jsonb) from public;
grant execute on function public.crm_directory(jsonb) to anon,authenticated;

create or replace function public.crm_chat(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); aid uuid:=(p_data->>'academy_id')::uuid; tid uuid:=(p_data->>'thread')::uuid;
 is_staff boolean:=aid is not null; item crm_private.conversations%rowtype; msg text:=trim(p_data->>'body'); token uuid:=(p_data->>'nonce')::uuid; ret jsonb;
begin
 if actor is null or not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null) then return jsonb_build_object('error','Verifica tu correo.');end if;
 if is_staff and not exists(select 1 from public.academy_members where academy_id=aid and user_id=actor and role in ('owner','admin')) then return jsonb_build_object('error','Sin permiso.');end if;
 if p_action='lookup' and not is_staff then
  return jsonb_build_object('thread',(select t.id from crm_private.conversations t join public.crm_portal_profiles p on p.academy_id=t.academy_id where p.slug=p_data->>'slug' and p.published and t.visitor=actor));
 end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(x order by x.updated_at desc,x.id) from (
   select t.id,t.updated_at,case when is_staff then t.stage end stage,
   case when is_staff then u.email else a.name end label,
   (select left(m.body,90) from crm_private.messages m where m.thread=t.id order by m.id desc limit 1) preview,
   (select count(*) from crm_private.messages m where m.thread=t.id and m.staff<>is_staff and not m.seen) unread
   from crm_private.conversations t join public.academies a on a.id=t.academy_id join auth.users u on u.id=t.visitor
   where (case when is_staff then t.academy_id=aid else t.visitor=actor end)
   and (not is_staff or coalesce(p_data->>'stage','')='' or t.stage=p_data->>'stage')
   order by t.updated_at desc,t.id limit 31 offset least(10000,greatest(0,coalesce((p_data->>'offset')::int,0)))
  ) x),'[]'::jsonb);
 end if;
 if p_action='send' then
  if token is null or coalesce(length(msg),0) not between 1 and 1200 then return jsonb_build_object('error','Escribe un mensaje de hasta 1.200 caracteres.'); end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,118));
  if (select count(*) from crm_private.messages where sender=actor and created_at>now()-interval '1 minute')>=15 or
    (select count(*) from crm_private.messages where sender=actor and created_at>now()-interval '1 day')>=300 then return jsonb_build_object('error','Alcanzaste el límite de mensajes. Intenta más tarde.');end if;
  if tid is null and not is_staff then
   select p.academy_id into aid from public.crm_portal_profiles p join public.academies a on a.id=p.academy_id where p.slug=p_data->>'slug' and p.published and (a.paid_until>now() or a.created_at+interval '720 hours'>now());
   if aid is null then return jsonb_build_object('error','Academia no disponible.');end if;
   insert into crm_private.conversations(academy_id,visitor) values(aid,actor) on conflict(academy_id,visitor) do nothing;
   select id into tid from crm_private.conversations where academy_id=aid and visitor=actor;
  end if;
 end if;
 select * into item from crm_private.conversations t where t.id=tid and (case when is_staff then t.academy_id=aid else t.visitor=actor end) for update;
 if not found then return jsonb_build_object('error','Conversación no disponible.');end if;
 if p_action='stage' and is_staff and p_data->>'stage' in ('new','contacted','trial','attended','joined','closed') then
  update crm_private.conversations set stage=p_data->>'stage' where id=tid;return jsonb_build_object('ok',true);
 elsif p_action='send' then
  if not exists(select 1 from public.academies a join public.crm_portal_profiles p on p.academy_id=a.id where a.id=item.academy_id and (p.published or is_staff) and (a.paid_until>now() or a.created_at+interval '720 hours'>now())) then return jsonb_build_object('error','Chat no disponible.');end if;
  insert into crm_private.messages(thread,staff,sender,body,nonce) values(tid,is_staff,actor,msg,token) on conflict(sender,nonce) do nothing;
  if found then update crm_private.conversations set updated_at=clock_timestamp(),stage=case when is_staff and stage='new' then 'contacted' when not is_staff and stage='closed' then 'new' else stage end where id=tid;end if;
 elsif p_action is distinct from 'read' then return jsonb_build_object('error','Acción inválida.');end if;
 select coalesce(jsonb_agg(x order by x.id),'[]'::jsonb) into ret from (
  select id,staff=is_staff mine,body,created_at from crm_private.messages where thread=tid and id<coalesce((p_data->>'before')::bigint,9223372036854775807) order by id desc limit 40
 ) x;
 update crm_private.messages set seen=true where thread=tid and staff<>is_staff and not seen and id in (select (j->>'id')::bigint from jsonb_array_elements(ret) j);
 return jsonb_build_object('thread',tid,'messages',ret);
exception when invalid_text_representation or numeric_value_out_of_range then return jsonb_build_object('error','Solicitud inválida.');
end $$;
revoke all on function public.crm_chat(text,jsonb) from public,anon;
grant execute on function public.crm_chat(text,jsonb) to authenticated;
CREATE OR REPLACE FUNCTION public.crm_portal_public(p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.crm_portal_profiles%rowtype; a public.academies%rowtype; c public.crm_classes%rowtype;
 nm text; em text; ph text; available integer;
begin
 if p_action not in ('read','request') or coalesce(p_data->>'slug','') !~ '^[a-z0-9][a-z0-9-]{2,59}$' then return jsonb_build_object('error','Página no disponible.'); end if;
 select * into p from public.crm_portal_profiles where slug=p_data->>'slug' and published;
 if not found then return jsonb_build_object('error','Página no disponible.'); end if;
 select * into a from public.academies where id=p.academy_id;
 if not found or not (coalesce(a.paid_until>now(),false) or a.created_at+interval '720 hours'>now()) then return jsonb_build_object('error','Página no disponible.'); end if;
 if p_action='read' then
  return jsonb_build_object('name',a.name,'city',a.city,'country',a.country,'disciplines',coalesce(a.disciplines,array[a.discipline]),'logo_data',a.logo_data,
   'description',p.description,'address',p.address,'contact',p.contact,'whatsapp',p.whatsapp,'rating',(select round(avg(stars),1) from crm_private.academy_ratings where academy_id=a.id),'votes',(select count(*) from crm_private.academy_ratings where academy_id=a.id),'classes',
   (select coalesce(jsonb_agg(x order by x.starts_at),'[]'::jsonb) from
     (select c1.id,c1.name,c1.starts_at,greatest(0,c1.capacity-(select count(*) from public.crm_bookings b where b.class_id=c1.id)) as available
      from public.crm_classes c1 where c1.academy_id=a.id and c1.starts_at>now() and c1.starts_at<=now()+interval '30 days' order by c1.starts_at limit 100) x),
   'plans',case when p.show_prices then (select coalesce(jsonb_agg(x order by x.price),'[]'::jsonb) from (select name,price from public.crm_plans where academy_id=a.id and active order by price limit 30) x) else '[]'::jsonb end);
 end if;
 if p_data->>'consent' is distinct from 'true' then return jsonb_build_object('error','Debes aceptar compartir tus datos.'); end if;
 nm:=trim(coalesce(p_data->>'name','')); em:=lower(trim(coalesce(p_data->>'email',''))); ph:=trim(coalesce(p_data->>'phone',''));
 if length(nm) not between 2 and 120 or length(em) not between 3 and 254 or em !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(ph)>30 then return jsonb_build_object('error','Revisa tus datos.'); end if;
 -- Requests never consume a class seat; serialize rate limits and duplicate checks per academy.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(a.id::text, 48391));
 if not exists(select 1 from public.crm_portal_profiles where academy_id=a.id and published and slug=p.slug) then return jsonb_build_object('error','Página no disponible.'); end if;
 select * into c from public.crm_classes where academy_id=a.id and id=(p_data->>'class_id')::uuid and starts_at>now() and starts_at<=now()+interval '30 days';
 if not found then return jsonb_build_object('error','Clase no disponible.'); end if;
 select c.capacity-count(*) into available from public.crm_bookings where class_id=c.id;
 if available<=0 then return jsonb_build_object('error','Esta clase ya no tiene cupos.'); end if;
 if exists(select 1 from public.crm_portal_requests where class_id=c.id and email=em and status='pending') then return jsonb_build_object('ok',true); end if;
 if (select count(*) from public.crm_portal_requests where academy_id=a.id and created_at>now()-interval '24 hours')>=100 or
 (select count(*) from public.crm_portal_requests where academy_id=a.id and email=em and created_at>now()-interval '24 hours')>=5 then return jsonb_build_object('error','No se pueden recibir más solicitudes por ahora. Intenta más tarde.'); end if;
 insert into public.crm_portal_requests(academy_id,class_id,name,email,phone) values(a.id,c.id,nm,em,ph);
 return jsonb_build_object('ok',true);
exception when invalid_text_representation then return jsonb_build_object('error','Solicitud inválida.');
end $function$;
CREATE OR REPLACE FUNCTION public.crm_portal_manage(p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); aid uuid; a public.academies%rowtype; p public.crm_portal_profiles%rowtype; req public.crm_portal_requests%rowtype; sid uuid; matches integer; slug_value text;
begin
 aid:=(p_data->>'academy_id')::uuid;
 if actor is null or not exists(select 1 from public.academy_members where academy_id=aid and user_id=actor and role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso'); end if;
 select * into a from public.academies where id=aid;
 if not found then return jsonb_build_object('error','Sin acceso'); end if;
 if p_action='list' then
  select * into p from public.crm_portal_profiles where academy_id=aid;
  return jsonb_build_object('profile',case when p.academy_id is null then null else to_jsonb(p) end,'requests',
   (select coalesce(jsonb_agg(x order by x.created_at desc),'[]'::jsonb) from (select r.id,r.name,r.email,r.phone,r.created_at,c.name as class_name,c.starts_at from public.crm_portal_requests r join public.crm_classes c on c.id=r.class_id and c.academy_id=r.academy_id where r.academy_id=aid and r.status='pending' order by r.created_at desc limit 100) x));
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(aid::text,48391));
 if p_action='save' then
  slug_value:=lower(trim(coalesce(p_data->>'slug','')));
  if slug_value !~ '^[a-z0-9][a-z0-9-]{2,59}$' or length(coalesce(p_data->>'description',''))>1000 or length(coalesce(p_data->>'address',''))>200 or length(coalesce(p_data->>'contact',''))>254 then return jsonb_build_object('error','Revisa los datos de la página.'); end if;
  if p_data->>'published'='true' and not(coalesce(a.paid_until>now(),false) or a.created_at+interval '720 hours'>now()) then return jsonb_build_object('error','Membresía SIJAK pendiente.'); end if;
  if coalesce(p_data->>'whatsapp','')<>'' and p_data->>'whatsapp' !~ '^[1-9][0-9]{7,14}$' then return jsonb_build_object('error','Revisa el número de WhatsApp con código de país.');end if;
  insert into public.crm_portal_profiles(academy_id,slug,published,description,address,contact,show_prices)
   values(aid,slug_value,coalesce(p_data->>'published'='true',false),trim(coalesce(p_data->>'description','')),trim(coalesce(p_data->>'address','')),trim(coalesce(p_data->>'contact','')),coalesce(p_data->>'show_prices'='true',false))
   on conflict(academy_id) do update set slug=excluded.slug,published=excluded.published,description=excluded.description,address=excluded.address,contact=excluded.contact,show_prices=excluded.show_prices;
  if p_data ? 'whatsapp' then update public.crm_portal_profiles set whatsapp=coalesce(p_data->>'whatsapp','') where academy_id=aid;end if;
  return jsonb_build_object('ok',true);
 elsif p_action in ('accept','reject') then
  select * into req from public.crm_portal_requests where id=(p_data->>'id')::uuid and academy_id=aid and status='pending' for update;
  if not found then return jsonb_build_object('error','Solicitud no disponible.'); end if;
  if p_action='reject' then update public.crm_portal_requests set status='rejected' where id=req.id;return jsonb_build_object('ok',true); end if;
  if not(coalesce(a.paid_until>now(),false) or a.created_at+interval '720 hours'>now()) then return jsonb_build_object('error','Membresía SIJAK pendiente.'); end if;
  if not exists(select 1 from public.crm_classes where id=req.class_id and academy_id=aid and starts_at>now()) then return jsonb_build_object('error','La clase ya pasó.'); end if;
  select count(*) into matches from public.crm_students where academy_id=aid and lower(email)=req.email;
  if matches>1 then return jsonb_build_object('error','Hay varios alumnos con este correo. Revisa la ficha antes de confirmar.'); end if;
  select id into sid from public.crm_students where academy_id=aid and lower(email)=req.email limit 1;
  if sid is null then insert into public.crm_students(academy_id,name,email,phone) values(aid,req.name,req.email,req.phone) returning id into sid; end if;
  perform public.crm_book(aid,req.class_id,sid);
  update public.crm_portal_requests set status='accepted' where id=req.id;
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('error','Solicitud inválida.');
exception when unique_violation then return jsonb_build_object('error','Ese enlace ya se está utilizando.');
when invalid_text_representation then return jsonb_build_object('error','Solicitud inválida.');
when raise_exception then return jsonb_build_object('error','No fue posible confirmar la reserva. Revisa el cupo de la clase.');
end $function$;
CREATE OR REPLACE FUNCTION public.crm_student_portal(p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if p_action='revoke' then delete from crm_private.class_queue where student_id=sid;delete from crm_private.student_access where academy_id=aid and student_id=sid; return jsonb_build_object('ok',true); end if;
  select id into target from auth.users where lower(email)=lower(student.email) and email_confirmed_at is not null;
  if target is null then return jsonb_build_object('error','El alumno o apoderado debe crear una cuenta con el correo de la ficha y verificarla primero.'); end if;
  insert into crm_private.student_access(academy_id,student_id,user_id) values(aid,sid,target)
  on conflict(academy_id,student_id) do update set user_id=excluded.user_id,granted_at=now();
  return jsonb_build_object('ok',true);
 end if;
 if p_action='my' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'academy_id',a.id,'academy',a.name,'name',s.name,'belt_grades',s.belt_grades,
     'slug',(select slug from public.crm_portal_profiles where academy_id=a.id and published),
     'rating',(select stars from crm_private.academy_ratings where academy_id=a.id and visitor=uid),
     'attended',(select count(*) from public.crm_bookings where academy_id=a.id and student_id=s.id and attendance_status='present'),
     'disciplines',a.disciplines,'active',(a.paid_until>now() or a.created_at+interval '720 hours'>now()),
     'dues',(select coalesce(jsonb_agg(d),'[]'::jsonb) from (select id,amount,due_on,status,method,paid_at,concept from crm_private.dues where academy_id=a.id and student_id=s.id and status in ('pending','paid') order by due_on desc limit 100) d),
     'balance',(select coalesce(sum(amount),0) from crm_private.dues where academy_id=a.id and student_id=s.id and status='pending'),
     'classes',(select coalesce(jsonb_agg(c),'[]'::jsonb) from (select c.id,c.name,c.starts_at,exists(select 1 from crm_private.class_queue q where q.student_id=s.id and q.class_id=c.id and q.actor=uid) queued,exists(select 1 from public.crm_bookings b where b.class_id=c.id and b.student_id=s.id) booked,greatest(0,c.capacity-(select count(*) from public.crm_bookings b where b.class_id=c.id)) available from public.crm_classes c where c.academy_id=a.id and c.starts_at>now() and c.starts_at<=now()+interval '30 days' order by c.starts_at limit 50)c)
     ) order by a.name,s.name),'[]'::jsonb)
    from crm_private.student_access sa join public.crm_students s on (s.academy_id,s.id)=(sa.academy_id,sa.student_id) join public.academies a on a.id=sa.academy_id where sa.user_id=uid and lower(s.email)=mail);
 end if;
 if p_action in ('book','cancel','wait','leave','rate') then
  aid:=(p_data->>'academy_id')::uuid;sid:=(p_data->>'student_id')::uuid;cid:=(p_data->>'class_id')::uuid;
  if not exists(select 1 from crm_private.student_access sa join public.crm_students s on (s.academy_id,s.id)=(sa.academy_id,sa.student_id) join public.academies a on a.id=sa.academy_id where sa.academy_id=aid and sa.student_id=sid and sa.user_id=uid and lower(s.email)=mail and (a.paid_until>now() or a.created_at+interval '720 hours'>now())) then return jsonb_build_object('error','Sin acceso vigente.'); end if;
  if p_action='rate' then
   if coalesce(p_data->>'stars','') !~ '^[1-5]$' or not exists(select 1 from public.crm_bookings b join public.crm_classes c on c.id=b.class_id where b.academy_id=aid and b.student_id=sid and b.attendance_status='present' and c.starts_at<=now()) then return jsonb_build_object('error','Necesitas una asistencia confirmada para valorar.');end if;
   insert into crm_private.academy_ratings values(aid,uid,(p_data->>'stars')::smallint) on conflict(academy_id,visitor) do update set stars=excluded.stars;
   return jsonb_build_object('ok',true);
  end if;
  select * into session from public.crm_classes where academy_id=aid and id=cid and starts_at>now() and starts_at<=now()+interval '30 days' for update;
  if not found then return jsonb_build_object('error','Clase no disponible.'); end if;
  if p_action='leave' then delete from crm_private.class_queue where class_id=cid and student_id=sid and actor=uid;
  elsif p_action='wait' then
   if exists(select 1 from public.crm_bookings where class_id=cid and student_id=sid) or (select count(*) from public.crm_bookings where class_id=cid)<session.capacity then return jsonb_build_object('error','La disponibilidad cambió. Actualiza tus clases.');end if;
   insert into crm_private.class_queue(class_id,student_id,actor) values(cid,sid,uid) on conflict do nothing;
  elsif p_action='cancel' then delete from public.crm_bookings where academy_id=aid and class_id=cid and student_id=sid and attendance_status='unmarked';
   if not found then return jsonb_build_object('error','Reserva no cancelable.');end if;
   select q.student_id into target from crm_private.class_queue q join crm_private.student_access sa on sa.student_id=q.student_id and sa.academy_id=aid and sa.user_id=q.actor join public.crm_students s on s.id=sa.student_id join auth.users u on u.id=sa.user_id and lower(u.email)=lower(s.email) and u.email_confirmed_at is not null
   where q.class_id=cid and not exists(select 1 from public.crm_bookings b where b.class_id=cid and b.student_id=q.student_id)
   order by q.requested_at,q.student_id limit 1;
   if target is not null and (select count(*) from public.crm_bookings where class_id=cid)<session.capacity then
    perform public.crm_book(aid,cid,target);
    delete from crm_private.class_queue where class_id=cid and student_id=target;
   end if;
  else
   if not exists(select 1 from public.crm_bookings where class_id=cid and student_id=sid) then
    if (select count(*) from public.crm_bookings where class_id=cid)>=session.capacity then return jsonb_build_object('error','Sin cupos.'); end if;
    delete from crm_private.class_queue where class_id=cid and student_id=sid;
    insert into public.crm_bookings(academy_id,class_id,student_id) values(aid,cid,sid);
   end if;
  end if;
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('error','Acción inválida.');
exception when invalid_text_representation then return jsonb_build_object('error','Solicitud inválida.');
end $function$;

create or replace function public.crm_sheet_phone(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare aid uuid:=(p_data->>'academy_id')::uuid; sid uuid:=(p_data->>'student_id')::uuid; ph text:=trim(p_data->>'phone');
begin
if p_action is distinct from 'edit' or ph is null or length(ph)>30 or not exists(select 1 from public.academy_members m join public.academies a on a.id=m.academy_id where m.academy_id=aid and user_id=auth.uid() and role in ('owner','admin') and (a.paid_until>now() or a.created_at+interval '720 hours'>now())) then return jsonb_build_object('error','Cambio no autorizado.'); end if;
update public.crm_students set phone=ph where academy_id=aid and id=sid and coalesce(phone,'')=p_data->>'previous';
if not found then return jsonb_build_object('error','La ficha cambió. Actualiza la página.');end if;
return jsonb_build_object('ok',true);
end $$;
revoke all on function public.crm_sheet_phone(text,jsonb) from public,anon;
grant execute on function public.crm_sheet_phone(text,jsonb) to authenticated;
