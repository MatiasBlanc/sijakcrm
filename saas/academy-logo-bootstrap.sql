-- Apply after schema.sql, disciplines.sql and referrals.sql, in SIJAK CRM only.
-- Nullable compact raster value; original images never reach the database.
begin;
alter table public.academies add column logo_data text;
alter table public.academies add constraint academy_logo_data_check check (
 logo_data is null or (length(logo_data)<=24576 and logo_data ~ '^data:image/(webp|png);base64,[A-Za-z0-9+/]+={0,2}$')
);
-- Keep the prior seven-argument overload for backwards compatibility.
create function public.crm_create_academy(p_user uuid,p_name text,p_country text,p_city text,p_disciplines text[],p_student_range text,p_contact_email text,p_logo_data text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare aid uuid;
begin
 aid:=public.crm_create_academy(p_user,p_name,p_country,p_city,p_disciplines,p_student_range,p_contact_email);
 update public.academies set logo_data=p_logo_data where id=aid and created_by=p_user;
 return aid;
end $$;
revoke all on function public.crm_create_academy(uuid,text,text,text,text[],text,text,text) from public,anon,authenticated;
grant execute on function public.crm_create_academy(uuid,text,text,text,text[],text,text,text) to service_role;

-- One service-only RPC for initial dashboard load. p_user comes from a verified
-- Worker auth session; the optional academy is selected ONLY from memberships.
create function public.crm_dashboard_bootstrap(p_user uuid,p_academy uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare memberships jsonb; aid uuid; academy jsonb; dashboard jsonb;
begin
 select coalesce(jsonb_agg(jsonb_build_object(
   'role',m.role,'academies',jsonb_build_object('id',a.id,'name',a.name,'paid_until',a.paid_until)
 ) order by a.id),'[]'::jsonb)
 into memberships from public.academy_members m join public.academies a on a.id=m.academy_id where m.user_id=p_user;
 select m.academy_id into aid from public.academy_members m join public.academies a on a.id=m.academy_id
 where m.user_id=p_user order by (m.academy_id is not distinct from p_academy) desc,m.academy_id limit 1;
 if aid is not null then
   select to_jsonb(a) into academy from public.academies a where a.id=aid;
   dashboard:=jsonb_build_object(
     'academy',academy,
     'crm_students',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select * from public.crm_students where academy_id=aid limit 1000)x),
     'crm_plans',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select * from public.crm_plans where academy_id=aid limit 1000)x),
     'crm_classes',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select * from public.crm_classes where academy_id=aid limit 1000)x),
     'crm_bookings',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select * from public.crm_bookings where academy_id=aid limit 1000)x),
     'crm_subscriptions',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select * from public.crm_subscriptions where academy_id=aid limit 1000)x),
     'crm_payments',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select * from public.crm_payments where academy_id=aid limit 1000)x),
     'connected',exists(select 1 from public.crm_mp_connections where academy_id=aid)
   );
 end if;
 return jsonb_build_object('memberships',memberships,'dashboard',dashboard);
end $$;
revoke all on function public.crm_dashboard_bootstrap(uuid,uuid) from public,anon,authenticated;
grant execute on function public.crm_dashboard_bootstrap(uuid,uuid) to service_role;

-- Preserve referral behavior and create logo atomically with the academy.
create or replace function public.crm_referrals(p_action text,p_actor uuid,p_data jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare aid uuid; sid uuid; lid uuid; rid uuid; c public.crm_referral_codes%rowtype; campaign public.crm_referral_campaigns%rowtype; lead public.crm_referral_leads%rowtype; sc text; token text; nm text; em text; ph text; terms jsonb; role_name text; target uuid; n integer;
begin
 token:=lower(btrim(coalesce(p_data->>'code','')));
 if p_action in ('public','lead') then
   select * into c from public.crm_referral_codes where code=token and scope='student';
   if not found or not exists(select 1 from public.crm_referral_campaigns where academy_id=c.academy_id and enabled) then return jsonb_build_object('error','Enlace inválido o campaña inactiva'); end if;
   if p_action='public' then return jsonb_build_object('academy',(select name from public.academies where id=c.academy_id)); end if;
   nm:=btrim(p_data->>'name'); em:=lower(btrim(p_data->>'email')); ph:=coalesce(p_data->>'phone','');
   if nm is null or length(nm) not between 2 and 120 or em is null or length(em)>254 or em !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(ph)>30 or p_data->>'consent' is distinct from 'true' then return jsonb_build_object('error','Revisa los datos y acepta el contacto'); end if;
   perform pg_advisory_xact_lock(hashtextextended(c.academy_id::text,17));
   if (select count(*) from public.crm_referral_leads where academy_id=c.academy_id and created_at>now()-interval '1 day')>=100 or (select count(*) from public.crm_referral_leads where code=token and created_at>now()-interval '1 day')>=20 then return jsonb_build_object('error','Límite diario de solicitudes alcanzado'); end if;
   if not exists(select 1 from public.crm_students where academy_id=c.academy_id and lower(btrim(email))=em) then
     insert into public.crm_referral_leads(code,academy_id,name,email,phone) values(token,c.academy_id,nm,em,ph) on conflict(academy_id,email) do nothing;
   end if;
   return jsonb_build_object('ok',true);
 end if;
 if p_actor is null then return jsonb_build_object('error','Sin acceso'); end if;
 if p_action='academy_create' then
   perform pg_advisory_xact_lock(hashtextextended(p_actor::text,18));
   if exists(select 1 from public.academy_members where user_id=p_actor) then return jsonb_build_object('error','La invitación solo aplica a academias nuevas'); end if;
   select * into c from public.crm_referral_codes where code=token and scope='academy';
   if not found then return jsonb_build_object('error','Código de academia inválido; puedes quitarlo y continuar'); end if;
   if exists(select 1 from public.academies where id=c.academy_id and (created_by=p_actor or (contact_email is not null and lower(contact_email)=lower(p_data->>'contact_email')))) then return jsonb_build_object('error','No se permiten autorreferidos'); end if;
   aid:=public.crm_create_academy(p_actor,p_data->>'name',p_data->>'country',p_data->>'city',array(select jsonb_array_elements_text(p_data->'disciplines')),p_data->>'student_range',p_data->>'contact_email',p_data->>'logo_data');
   insert into public.crm_referrals(code,scope,referrer_academy,referred_academy,terms,required_payments) values(c.code,'academy',c.academy_id,aid,jsonb_build_object('name','Invita academias','beneficiary','both','rule','Dos cuotas mensuales verificadas; crédito de primera cuota sujeto a revisión'),2) returning id into rid;
   insert into public.crm_referral_rewards(referral_id,beneficiary,reward_type,reward_value,reward_label) values(rid,'referrer','month',1,'1 mes SIJAK'),(rid,'referred','percent',50,'50% de primera cuota (crédito sujeto a revisión)');
   return jsonb_build_object('id',aid);
 end if;
 aid:=(p_data->>'academy_id')::uuid; sc:=p_data->>'scope';
 select role into role_name from public.academy_members where academy_id=aid and user_id=p_actor;
 if role_name is null or role_name not in ('owner','admin') then return jsonb_build_object('error','Sin acceso'); end if;
 if p_action='overview' then
   if sc not in ('student','academy') or sc is null then return jsonb_build_object('error','Programa inválido'); end if;
   if sc='academy' then insert into public.crm_referral_codes(academy_id,scope) values(aid,'academy') on conflict do nothing; end if;
   return jsonb_build_object('discounts_enabled',false,
     'campaign',(select to_jsonb(t) from public.crm_referral_campaigns t where academy_id=aid and sc='student'),
     'codes',coalesce((select jsonb_agg(jsonb_build_object('code',t.code,'student_id',t.student_id)) from public.crm_referral_codes t where t.academy_id=aid and t.scope=sc),'[]'::jsonb),
     'leads',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (select l.* from public.crm_referral_leads l where l.academy_id=aid and sc='student' order by l.created_at desc limit 200)t),'[]'::jsonb),
     'history',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'created_at',r.created_at,'terms',r.terms,'required_payments',r.required_payments,'referrer_student',r.referrer_student,'referred_student',r.referred_student,'direction',case when r.referrer_academy=aid then 'outgoing' else 'incoming' end,'counterparty',case when r.scope='academy' then (select name from public.academies where id=case when r.referrer_academy=aid then r.referred_academy else r.referrer_academy end) else null end,'progress',public.crm_referral_progress(r.id),'rewards',(select jsonb_agg(jsonb_build_object('beneficiary',w.beneficiary,'type',w.reward_type,'value',w.reward_value,'label',w.reward_label)) from public.crm_referral_rewards w where w.referral_id=r.id and (r.scope='student' or (w.beneficiary='referrer' and r.referrer_academy=aid) or (w.beneficiary='referred' and r.referred_academy=aid)))) order by r.created_at desc) from (select * from public.crm_referrals where scope=sc and (referrer_academy=aid or (scope='academy' and referred_academy=aid)) order by created_at desc limit 200)r),'[]'::jsonb));
 end if;
 if p_action='campaign' then
   insert into public.crm_referral_campaigns(academy_id,name,enabled,reward_type,reward_value,reward_label,beneficiary,required_payments)
   values(aid,p_data->>'name',coalesce((p_data->>'enabled')::boolean,false),p_data->>'reward_type',(p_data->>'reward_value')::int,coalesce(p_data->>'reward_label',''),p_data->>'beneficiary',(p_data->>'required_payments')::int)
   on conflict(academy_id) do update set name=excluded.name,enabled=excluded.enabled,reward_type=excluded.reward_type,reward_value=excluded.reward_value,reward_label=excluded.reward_label,beneficiary=excluded.beneficiary,required_payments=excluded.required_payments,updated_at=now();
   return jsonb_build_object('ok',true);
 end if;
 if p_action='code' then
   sid:=(p_data->>'student_id')::uuid;
   if not exists(select 1 from public.crm_referral_campaigns where academy_id=aid and enabled) then return jsonb_build_object('error','Activa una campaña primero'); end if;
   if not exists(select 1 from public.crm_students where academy_id=aid and id=sid) then return jsonb_build_object('error','Alumno no encontrado'); end if;
   insert into public.crm_referral_codes(academy_id,student_id,scope) values(aid,sid,'student') on conflict do nothing;
   return jsonb_build_object('code',(select code from public.crm_referral_codes where academy_id=aid and student_id=sid and scope='student'));
 end if;
 if p_action in ('accept','reject','student_create') then
   perform pg_advisory_xact_lock(hashtextextended(aid::text,17));
   if p_action in ('accept','reject') then
     lid:=(p_data->>'lead_id')::uuid;
     select * into lead from public.crm_referral_leads where id=lid and academy_id=aid and status='pending' for update;
     if not found then return jsonb_build_object('error','Solicitud ya procesada o no encontrada'); end if;
     if p_action='reject' then update public.crm_referral_leads set status='rejected' where id=lid; return jsonb_build_object('ok',true); end if;
     token:=lead.code; nm:=lead.name; em:=lead.email; ph:=lead.phone;
   else nm:=p_data->>'name'; em:=lower(btrim(p_data->>'email')); ph:=coalesce(p_data->>'phone',''); end if;
   if exists(select 1 from public.crm_students where academy_id=aid and lower(btrim(email))=em) then return jsonb_build_object('error','Ya existe un alumno con ese correo'); end if;
   if token<>'' then
      select * into c from public.crm_referral_codes where code=token and scope='student' and academy_id=aid;
      if not found then return jsonb_build_object('error','Código inválido para esta academia'); end if;
      select * into campaign from public.crm_referral_campaigns where academy_id=aid and enabled for share;
      if not found then return jsonb_build_object('error','Campaña inactiva'); end if;
      if exists(select 1 from public.crm_students where id=c.student_id and (lower(btrim(email))=em or (length(regexp_replace(ph,'[^0-9]','','g'))>=7 and regexp_replace(phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g')))) then return jsonb_build_object('error','No se permiten autorreferidos'); end if;
   end if;
   insert into public.crm_students(academy_id,name,email,phone) values(aid,nm,em,ph) returning id into sid;
   if token<>'' then
      terms:=to_jsonb(campaign)-'academy_id';
      insert into public.crm_referrals(code,scope,referrer_academy,referrer_student,referred_academy,referred_student,terms,required_payments) values(token,'student',aid,c.student_id,aid,sid,terms,campaign.required_payments) returning id into rid;
      insert into public.crm_referral_rewards(referral_id,beneficiary,reward_type,reward_value,reward_label)
      select rid,side,campaign.reward_type,campaign.reward_value,campaign.reward_label from unnest(array['referrer','referred']) side where campaign.beneficiary in (side,'both');
   end if;
   if lid is not null then update public.crm_referral_leads set status='accepted' where id=lid; end if;
   return jsonb_build_object('id',sid);
 end if;
 return jsonb_build_object('error','Acción inválida');
end $$;
revoke all on function public.crm_referrals(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.crm_referrals(text,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
