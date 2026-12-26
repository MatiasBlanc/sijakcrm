-- SIJAK CRM: opt-in public academy profiles and moderated requests.
begin;
create table if not exists public.crm_portal_profiles (
 academy_id uuid primary key references public.academies(id) on delete cascade,
 slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,59}$'),
 published boolean not null default false,
 description text not null default '' check (length(description)<=1000),
 address text not null default '' check (length(address)<=200),
 contact text not null default '' check (length(contact)<=254),
 show_prices boolean not null default false
);
create table if not exists public.crm_portal_requests (
 id uuid primary key default gen_random_uuid(),
 academy_id uuid not null references public.academies(id) on delete cascade,
 class_id uuid not null,
 name text not null check(length(name) between 2 and 120),
 email text not null check(length(email) between 3 and 254),
 phone text not null default '' check(length(phone)<=30),
 status text not null default 'pending' check(status in ('pending','accepted','rejected')),
 created_at timestamptz not null default now(),
 foreign key(academy_id,class_id) references public.crm_classes(academy_id,id) on delete cascade
);
create unique index if not exists crm_portal_request_pending on public.crm_portal_requests(class_id,email) where status='pending';
create index if not exists crm_portal_request_academy_date on public.crm_portal_requests(academy_id,created_at desc);
alter table public.crm_portal_profiles enable row level security;
alter table public.crm_portal_requests enable row level security;
revoke all on public.crm_portal_profiles,public.crm_portal_requests from public,anon,authenticated;
grant all on public.crm_portal_profiles,public.crm_portal_requests to service_role;

-- Only expressly published, active academies can be read. No student IDs or contacts are returned.
create or replace function public.crm_portal_public(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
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
   'description',p.description,'address',p.address,'contact',p.contact,'classes',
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
end $$;

-- Management RPC enforces academy membership from verified Supabase Auth, not request metadata.
create or replace function public.crm_portal_manage(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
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
  insert into public.crm_portal_profiles(academy_id,slug,published,description,address,contact,show_prices)
   values(aid,slug_value,coalesce(p_data->>'published'='true',false),trim(coalesce(p_data->>'description','')),trim(coalesce(p_data->>'address','')),trim(coalesce(p_data->>'contact','')),coalesce(p_data->>'show_prices'='true',false))
   on conflict(academy_id) do update set slug=excluded.slug,published=excluded.published,description=excluded.description,address=excluded.address,contact=excluded.contact,show_prices=excluded.show_prices;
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
end $$;
revoke all on function public.crm_portal_public(text,jsonb),public.crm_portal_manage(text,jsonb) from public,anon,authenticated;
grant execute on function public.crm_portal_public(text,jsonb) to anon,authenticated;
grant execute on function public.crm_portal_manage(text,jsonb) to authenticated;
commit;
