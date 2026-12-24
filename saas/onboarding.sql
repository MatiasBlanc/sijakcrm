-- Additive migration; no existing roles, academies or payments are changed.
begin;
alter table public.academies add column if not exists contact_phone text check (length(contact_phone)<=30);
create schema if not exists crm_private;
revoke all on schema crm_private from public,anon;
grant usage on schema crm_private to authenticated;
create table crm_private.instructor_invites (
  code_hash bytea primary key,
  academy_id uuid not null references public.academies(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now()+interval '7 days',
  used_at timestamptz
);
create table crm_private.instructor_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  academy_id uuid references public.academies(id) on delete set null,
  academy_name text not null check(length(academy_name) between 2 and 120),
  phone text check(length(phone)<=30),
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
alter table crm_private.instructor_invites enable row level security;
alter table crm_private.instructor_requests enable row level security;
revoke all on crm_private.instructor_invites,crm_private.instructor_requests from public,anon,authenticated;
create function crm_private.onboard(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); aid uuid; target uuid; code text; invitation crm_private.instructor_invites%rowtype;
  request crm_private.instructor_requests%rowtype; result jsonb; nm text; city text; phone text; mail text;
begin
  if actor is null then return jsonb_build_object('error','Inicia sesión'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,18));
  if p_action='status' then
    select * into request from crm_private.instructor_requests where user_id=actor;
    return jsonb_build_object('status',request.status,'academy_name',request.academy_name);
  elsif p_action in ('owner','join','request') then
    if exists(select 1 from public.academy_members where user_id=actor) then
      return jsonb_build_object('error','Ya perteneces a una academia.');
    end if;
    nm:=btrim(coalesce(p_data->>'name','')); city:=btrim(coalesce(p_data->>'city','')); phone:=nullif(btrim(coalesce(p_data->>'phone','')),'');
    if length(phone)>30 then return jsonb_build_object('error','Teléfono demasiado largo.'); end if;
    if p_action='owner' then
      if length(nm) not between 2 and 120 or length(city) not between 2 and 100 then return jsonb_build_object('error','Completa el nombre y la ciudad.'); end if;
      select email into mail from auth.users where id=actor;
      if coalesce(p_data->>'referral_code','')<>'' then
        result:=public.crm_referrals('academy_create',actor,jsonb_build_object('name',nm,'country','Chile','city',city,'disciplines',jsonb_build_array('Sin definir'),'student_range','Aún sin alumnos','contact_email',mail,'code',p_data->>'referral_code'));
        if result ? 'error' then return result; end if;
        aid:=(result->>'id')::uuid;
      else
        aid:=public.crm_create_academy(actor,nm,'Chile',city,array['Sin definir'],'Aún sin alumnos',mail);
      end if;
      update public.academies set contact_phone=phone where id=aid;
    elsif p_action='join' then
      code:=lower(btrim(coalesce(p_data->>'code','')));
      if code !~ '^[a-f0-9]{32}$' then return jsonb_build_object('error','Revisa el código de invitación.'); end if;
      select * into invitation from crm_private.instructor_invites where code_hash=pg_catalog.sha256(pg_catalog.convert_to(code,'UTF8')) for update;
      if not found or invitation.expires_at<=now() or invitation.used_at is not null then return jsonb_build_object('error','Código inválido, vencido o ya utilizado.'); end if;
      aid:=invitation.academy_id;
      insert into public.academy_members(academy_id,user_id,role) values(aid,actor,'instructor');
      update crm_private.instructor_invites set used_at=now() where code_hash=invitation.code_hash;
    else
      if length(nm) not between 2 and 120 then return jsonb_build_object('error','Escribe el nombre de la academia.'); end if;
      -- Only route to an unambiguous exact match; don't expose the directory.
      select case when count(*)=1 then min(id::text)::uuid else null end into aid from public.academies where lower(btrim(name))=lower(nm);
      insert into crm_private.instructor_requests(user_id,academy_id,academy_name,phone) values(actor,aid,nm,phone)
        on conflict(user_id) do update set academy_id=excluded.academy_id,academy_name=excluded.academy_name,phone=excluded.phone,status='pending',created_at=now();
      return jsonb_build_object('status','pending','academy_name',nm);
    end if;
    delete from crm_private.instructor_requests where user_id=actor;
    return jsonb_build_object('id',aid);
  elsif p_action in ('generate','requests','approve','reject','phone') then
    aid:=(p_data->>'academy_id')::uuid;
    if not exists(select 1 from public.academy_members where academy_id=aid and user_id=actor and role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso'); end if;
    if p_action='phone' then
      phone:=nullif(btrim(coalesce(p_data->>'phone','')),'');
      if length(phone)>30 then return jsonb_build_object('error','Teléfono demasiado largo.'); end if;
      update public.academies set contact_phone=phone where id=aid;
      return jsonb_build_object('ok',true);
    elsif p_action='generate' then
      code:=replace(pg_catalog.gen_random_uuid()::text,'-','');
      insert into crm_private.instructor_invites(code_hash,academy_id,created_by) values(pg_catalog.sha256(pg_catalog.convert_to(code,'UTF8')),aid,actor);
      return jsonb_build_object('code',code);
    elsif p_action='requests' then
      return jsonb_build_object('requests',(select coalesce(jsonb_agg(jsonb_build_object('id',r.user_id,'name',coalesce(u.raw_user_meta_data->>'full_name',u.email),'phone',r.phone)),'[]'::jsonb) from crm_private.instructor_requests r join auth.users u on u.id=r.user_id where r.academy_id=aid and r.status='pending'));
    else
      target:=(p_data->>'id')::uuid;
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target::text,18));
      select * into request from crm_private.instructor_requests where user_id=target and academy_id=aid and status='pending' for update;
      if not found then return jsonb_build_object('error','Solicitud no disponible.'); end if;
      if p_action='approve' then
        if exists(select 1 from public.academy_members where user_id=target) then return jsonb_build_object('error','El instructor ya pertenece a una academia.'); end if;
        insert into public.academy_members(academy_id,user_id,role) values(aid,target,'instructor');
      end if;
      update crm_private.instructor_requests set status=case when p_action='approve' then 'approved' else 'rejected' end where user_id=target;
      return jsonb_build_object('ok',true);
    end if;
  end if;
  return jsonb_build_object('error','Solicitud inválida.');
end $$;
revoke all on function crm_private.onboard(text,jsonb) from public,anon;
grant execute on function crm_private.onboard(text,jsonb) to authenticated;
create function public.crm_onboarding(p_action text,p_data jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select crm_private.onboard(p_action,p_data) $$;
revoke all on function public.crm_onboarding(text,jsonb) from public,anon;
grant execute on function public.crm_onboarding(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
