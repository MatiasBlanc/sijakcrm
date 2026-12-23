-- SIJAK CRM referrals. Additive migration, no pricing or billing changes.
begin;
create table public.crm_referral_campaigns (
 academy_id uuid primary key references public.academies(id) on delete cascade,
 name text not null check(length(name) between 2 and 100),
 enabled boolean not null default false,
 reward_type text not null check(reward_type in ('percent','fixed','month','custom')),
 reward_value integer not null check(reward_value between 0 and 10000000),
 reward_label text not null default '' check(length(reward_label)<=120),
 beneficiary text not null check(beneficiary in ('referrer','referred','both')),
 required_payments int not null check(required_payments in (1,2)),
 updated_at timestamptz not null default now(),
 check((reward_type='percent' and reward_value between 1 and 100) or (reward_type='fixed' and reward_value>0) or (reward_type='month' and reward_value=1) or (reward_type='custom' and reward_value=0 and length(btrim(reward_label))>0))
);
create table public.crm_referral_codes (
 code text primary key default replace(gen_random_uuid()::text,'-','') check(code~'^[0-9a-f]{32}$'),
 academy_id uuid not null references public.academies(id) on delete cascade,
 student_id uuid,
 scope text not null check(scope in ('student','academy')),
 created_at timestamptz not null default now(),
 foreign key(academy_id,student_id) references public.crm_students(academy_id,id) on delete cascade,
 check((scope='student')=(student_id is not null))
);
create unique index crm_referral_student_code on public.crm_referral_codes(academy_id,student_id) where scope='student';
create unique index crm_referral_academy_code on public.crm_referral_codes(academy_id) where scope='academy';
create table public.crm_referral_leads (
 id uuid primary key default gen_random_uuid(), code text not null references public.crm_referral_codes(code),
 academy_id uuid not null references public.academies(id),
 name text not null check(length(name) between 2 and 120),
 email text not null check(length(email) between 3 and 254),
 phone text not null default '' check(length(phone)<=30),
 created_at timestamptz not null default now(),
 status text not null default 'pending' check(status in ('pending','accepted','rejected')),
 unique(academy_id,email)
);
create table public.crm_referrals (
 id uuid primary key default gen_random_uuid(),
 code text not null references public.crm_referral_codes(code),
 scope text not null check(scope in ('student','academy')),
 referrer_academy uuid not null references public.academies(id),
 referrer_student uuid,
 referred_academy uuid not null references public.academies(id),
 referred_student uuid,
 terms jsonb not null,
 required_payments int not null check(required_payments in (1,2)),
 created_at timestamptz not null default now(),
 foreign key(referrer_academy,referrer_student) references public.crm_students(academy_id,id),
 foreign key(referred_academy,referred_student) references public.crm_students(academy_id,id),
 check((scope='student' and referrer_academy=referred_academy and referrer_student is not null and referred_student is not null and referrer_student<>referred_student) or (scope='academy' and referrer_academy<>referred_academy and referrer_student is null and referred_student is null))
);
create unique index crm_referral_target_student on public.crm_referrals(referred_academy,referred_student) where scope='student';
create unique index crm_referral_target_academy on public.crm_referrals(referred_academy) where scope='academy';
create index crm_referral_source on public.crm_referrals(referrer_academy,scope,created_at desc);
create index crm_referral_leads_code on public.crm_referral_leads(code,created_at);
create table public.crm_referral_rewards (
 id uuid primary key default gen_random_uuid(),
 referral_id uuid not null references public.crm_referrals(id),
 beneficiary text not null check(beneficiary in ('referrer','referred')),
 reward_type text not null check(reward_type in ('percent','fixed','month','custom')),
 reward_value int not null check(reward_value between 0 and 10000000),
 reward_label text not null,
 created_at timestamptz not null default now(),
 unique(referral_id,beneficiary)
);
-- Only newly reconciled, verified LIVE provider payments may qualify. No change to billing.
alter table public.crm_payments add column referral_verified boolean not null default false;
create function public.crm_record_payment(p_subscription uuid,p_provider text,p_amount integer,p_status text,p_approved timestamptz,p_updated timestamptz,p_live_verified boolean) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform public.crm_record_payment(p_subscription,p_provider,p_amount,p_status,p_approved,p_updated);
 update public.crm_payments set referral_verified=coalesce(p_live_verified,false)
 where provider_id=p_provider and subscription_id=p_subscription and provider_updated_at=p_updated and status=p_status;
end $$;
revoke all on function public.crm_record_payment(uuid,text,integer,text,timestamptz,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.crm_record_payment(uuid,text,integer,text,timestamptz,timestamptz,boolean) to service_role;
-- Current eligibility is derived from authoritative payments, so refunds cannot leave an earned credit.
create function public.crm_referral_progress(p_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('payments',case when count(p.provider_id)=0 then 0 when max(p.approved_at)-min(p.approved_at)>=interval '25 days' then 2 else 1 end,
 'first_payment',min(p.approved_at),'last_payment',max(p.approved_at),
 'status',case when count(p.provider_id)>0 and (r.required_payments=1 or max(p.approved_at)-min(p.approved_at)>=interval '25 days') then 'eligible_review' else 'pending' end)
 from public.crm_referrals r left join public.crm_subscriptions s on s.academy_id=r.referred_academy and s.kind=case when r.scope='academy' then 'platform' else 'student' end and s.student_id is not distinct from r.referred_student
 left join public.crm_payments p on p.subscription_id=s.id and p.academy_id=r.referred_academy and p.referral_verified and p.status='approved' and p.amount=s.amount and p.amount>0 and p.approved_at>=r.created_at and p.approved_at<=now()
 where r.id=p_id group by r.id,r.required_payments
$$;
-- One service-only RPC, access checked in DB as well as Worker. Codes are random and carry no PII.
create function public.crm_referrals(p_action text,p_actor uuid,p_data jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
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
   aid:=public.crm_create_academy(p_actor,p_data->>'name',p_data->>'country',p_data->>'city',array(select jsonb_array_elements_text(p_data->'disciplines')),p_data->>'student_range',p_data->>'contact_email');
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
do $$ declare t text; begin
 foreach t in array array['crm_referral_campaigns','crm_referral_codes','crm_referral_leads','crm_referrals','crm_referral_rewards'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
revoke all on function public.crm_referrals(text,uuid,jsonb),public.crm_referral_progress(uuid) from public,anon,authenticated;
grant execute on function public.crm_referrals(text,uuid,jsonb),public.crm_referral_progress(uuid) to service_role;
notify pgrst,'reload schema';
commit;
