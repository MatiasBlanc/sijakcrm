alter table public.crm_portal_profiles add column if not exists locations jsonb not null default '[]'::jsonb, add column if not exists promotion text not null default '', add column if not exists promotion_until date, add column if not exists cover text not null default '';
create or replace function public.crm_directory(p_data jsonb) returns jsonb language sql stable security definer set search_path='' as $$
 with pub as materialized (
 select p.slug,a.id,a.name,a.city,a.country,a.disciplines,p.locations,case when p.promotion_until>=(now() at time zone 'America/Santiago')::date then p.promotion end promotion,p.address,p.whatsapp,p.show_prices,left(p.description,160) description
 from public.crm_portal_profiles p join public.academies a on a.id=p.academy_id
 where p.published and (a.paid_until>now() or a.created_at+interval '720 hours'>now())
 ), filtered as (
 select * from pub where (position(crm_private.search_key(left(p_data->>'city',80)) in crm_private.search_key(city))>0 or exists(select 1 from jsonb_array_elements(locations) loc where position(crm_private.search_key(left(p_data->>'city',80)) in crm_private.search_key(loc->>'city'))>0))
 and position(crm_private.search_key(left(p_data->>'q',80)) in crm_private.search_key(concat_ws(' ',name,city,array_to_string(disciplines,' '))))>0
 and (coalesce(p_data->>'sport','')='' or p_data->>'sport'=any(disciplines))
 order by name,slug limit 13 offset least(12000,greatest(0,coalesce((p_data->>'page')::int,0)))*12
 )
 select jsonb_build_object('cities',(select jsonb_agg(city) from (select city from pub where trim(city)<>'' union select loc->>'city' from pub cross join lateral jsonb_array_elements(locations) loc order by 1 limit 500) ci),
 'sports',(select jsonb_agg(d) from (select distinct unnest(disciplines) d from pub order by d limit 200) sp),
 'items',coalesce((select jsonb_agg((to_jsonb(f)-'id'-'show_prices')||jsonb_build_object(
 'price',case when f.show_prices then (select min(price) from public.crm_plans where academy_id=f.id and active) end,
 'next',(select min(c.starts_at) from public.crm_classes c where c.academy_id=f.id and c.starts_at between now() and now()+interval '30 days' and c.capacity>(select count(*) from public.crm_bookings b where b.class_id=c.id)),
 'rating',(select round(avg(stars),1) from crm_private.academy_ratings where academy_id=f.id),
 'votes',(select count(*) from crm_private.academy_ratings where academy_id=f.id)) order by f.name,f.slug) from filtered f),'[]'::jsonb))
$$;
revoke all on function public.crm_directory(jsonb) from public;
grant execute on function public.crm_directory(jsonb) to anon,authenticated;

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
   'locations',p.locations,'cover',p.cover,'promotion',case when p.promotion_until>=(now() at time zone 'America/Santiago')::date then p.promotion end,'promotion_until',p.promotion_until,'description',p.description,'address',p.address,'contact',p.contact,'whatsapp',p.whatsapp,'rating',(select round(avg(stars),1) from crm_private.academy_ratings where academy_id=a.id),'votes',(select count(*) from crm_private.academy_ratings where academy_id=a.id),'classes',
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
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('error','Solicitud inválida.');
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
  if p_data ? 'locations' then
   if jsonb_typeof(p_data->'locations') is distinct from 'array' then return jsonb_build_object('error','Sedes inválidas.');end if;
   if jsonb_array_length(p_data->'locations')>10 or exists(select 1 from jsonb_array_elements(p_data->'locations') loc where jsonb_typeof(loc)<>'object' or coalesce(length(trim(loc->>'city')),0) not between 1 and 100 or coalesce(length(trim(loc->>'address')),0) not between 2 and 200 or coalesce(length(trim(loc->>'name')),0) not between 2 and 100 or length(coalesce(loc->>'schedule',''))>160) then return jsonb_build_object('error','Revisa el nombre, ciudad y dirección de cada sede.');end if;
  end if;
  if length(coalesce(p_data->>'promotion',''))>140 or (coalesce(p_data->>'promotion','')<>'' and coalesce(p_data->>'promotion_until','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then return jsonb_build_object('error','Incluye una fecha de término para la promoción.');end if;
  if coalesce(p_data->>'cover','')<>'' and (length(p_data->>'cover')>24576 or p_data->>'cover' !~ '^data:image/(png|webp);base64,[a-zA-Z0-9+/]+={0,2}$') then return jsonb_build_object('error','Imagen inválida.');end if;
  insert into public.crm_portal_profiles(academy_id,slug,published,description,address,contact,show_prices)
   values(aid,slug_value,coalesce(p_data->>'published'='true',false),trim(coalesce(p_data->>'description','')),trim(coalesce(p_data->>'address','')),trim(coalesce(p_data->>'contact','')),coalesce(p_data->>'show_prices'='true',false))
   on conflict(academy_id) do update set slug=excluded.slug,published=excluded.published,description=excluded.description,address=excluded.address,contact=excluded.contact,show_prices=excluded.show_prices;
  if p_data ? 'locations' then update public.crm_portal_profiles set locations=coalesce((select jsonb_agg(jsonb_build_object('name',trim(loc->>'name'),'city',trim(loc->>'city'),'address',trim(loc->>'address'),'schedule',trim(loc->>'schedule'))) from jsonb_array_elements(p_data->'locations') loc),'[]'::jsonb) where academy_id=aid;end if;
  if p_data ? 'promotion' then update public.crm_portal_profiles set promotion=trim(p_data->>'promotion'),promotion_until=nullif(p_data->>'promotion_until','')::date where academy_id=aid;end if;
  if p_data ? 'cover' then update public.crm_portal_profiles set cover=coalesce(p_data->>'cover','') where academy_id=aid;end if;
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
  update crm_private.conversations t set stage='trial' from auth.users u where t.academy_id=aid and t.visitor=u.id and lower(u.email)=req.email and t.stage in ('new','contacted');
  update public.crm_portal_requests set status='accepted' where id=req.id;
  return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('error','Solicitud inválida.');
exception when unique_violation then return jsonb_build_object('error','Ese enlace ya se está utilizando.');
when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('error','Solicitud inválida.');
when raise_exception then return jsonb_build_object('error','No fue posible confirmar la reserva. Revisa el cupo de la clase.');
end $function$;
