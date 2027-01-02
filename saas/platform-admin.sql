-- Administración de plataforma SIJAK. Migración aditiva: aplicar después de las migraciones de academia.
-- No cobra en Mercado Pago. Asignar o quitar una membresía solo cambia el acceso manual y deja auditoría.
-- Alta del primer propietario, una vez, en el SQL Editor:
--   insert into crm_private.platform_allowlist(email, role) values ('correo@dominio', 'owner');
-- Opcional: PLATFORM_ADMIN_EMAILS en el Worker, lista separada por comas. Si existe, también debe coincidir.
begin;
create schema if not exists crm_private;

do $portal$
begin
 if to_regclass('public.crm_portal_profiles') is null then
  create table public.crm_portal_profiles (
   academy_id uuid primary key references public.academies(id) on delete cascade,
   slug text not null unique check(slug ~ '^[a-z0-9][a-z0-9-]{2,59}$'),
   published boolean not null default false,
   description text not null default '',
   address text not null default '',
   contact text not null default '',
   show_prices boolean not null default false,
   whatsapp text not null default '',
   locations jsonb not null default '[]'::jsonb,
   promotion text not null default '',
   promotion_until date,
   cover text not null default ''
  );
  alter table public.crm_portal_profiles enable row level security;
  revoke all on public.crm_portal_profiles from public, anon, authenticated;
 end if;
end $portal$;
alter table public.crm_portal_profiles add column if not exists description text not null default '';
alter table public.crm_portal_profiles add column if not exists show_prices boolean not null default false;
alter table public.crm_portal_profiles add column if not exists promotion text not null default '';
alter table public.crm_portal_profiles add column if not exists promotion_until date;

create table if not exists crm_private.platform_allowlist (
 email text primary key check(email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
 role text not null check(role in ('owner','operator')),
 created_at timestamptz not null default now()
);
create table if not exists crm_private.platform_staff (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null unique,
 role text not null check(role in ('owner','operator')),
 claimed_at timestamptz not null default now()
);
create table if not exists crm_private.platform_plans (
 id text primary key check(id ~ '^[a-z][a-z0-9-]{1,31}$'),
 name text not null check(length(name) between 2 and 80),
 price integer not null check(price between 1 and 10000000),
 students integer not null check(students between 1 and 100000),
 active boolean not null default true,
 recommended boolean not null default false,
 updated_at timestamptz not null default now()
);
create table if not exists crm_private.platform_discounts (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check(code ~ '^[A-Z0-9][A-Z0-9-]{2,31}$'),
 name text not null check(length(name) between 2 and 80),
 kind text not null check(kind in ('percent','fixed','months')),
 value integer not null check(value between 1 and 10000000),
 active boolean not null default true,
 starts_on date,
 ends_on date,
 max_redemptions integer check(max_redemptions between 1 and 100000),
 note text not null default '' check(length(note) <= 240),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 check(kind <> 'percent' or value <= 100),
 check(kind <> 'months' or value <= 12),
 check(starts_on is null or ends_on is null or ends_on >= starts_on)
);
create table if not exists crm_private.platform_discount_grants (
 id uuid primary key default gen_random_uuid(),
 academy_id uuid not null references public.academies(id) on delete cascade,
 discount_id uuid not null references crm_private.platform_discounts(id),
 applied_by uuid not null references auth.users(id),
 applied_at timestamptz not null default now(),
 revoked_at timestamptz
);
create unique index if not exists platform_discount_grant_open on crm_private.platform_discount_grants(academy_id) where revoked_at is null;
create table if not exists crm_private.platform_grants (
 id uuid primary key default gen_random_uuid(),
 academy_id uuid not null references public.academies(id) on delete cascade,
 plan_id text not null,
 plan_name text not null,
 list_price integer not null check(list_price between 0 and 10000000),
 amount integer not null check(amount between 0 and 10000000),
 discount_id uuid references crm_private.platform_discounts(id),
 months integer not null check(months between 1 and 36),
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 note text not null default '' check(length(note) <= 240),
 revoked_at timestamptz,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 check(ends_at > starts_at),
 check(amount <= list_price)
);
create index if not exists platform_grants_academy_idx on crm_private.platform_grants(academy_id, created_at desc);
create table if not exists crm_private.platform_audit (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null references auth.users(id),
 action text not null,
 academy_id uuid,
 payload jsonb not null,
 created_at timestamptz not null default now()
);
create index if not exists platform_audit_created_idx on crm_private.platform_audit(created_at desc);

alter table crm_private.platform_allowlist enable row level security;
alter table crm_private.platform_staff enable row level security;
alter table crm_private.platform_plans enable row level security;
alter table crm_private.platform_discounts enable row level security;
alter table crm_private.platform_discount_grants enable row level security;
alter table crm_private.platform_grants enable row level security;
alter table crm_private.platform_audit enable row level security;
revoke all on crm_private.platform_allowlist, crm_private.platform_staff, crm_private.platform_plans, crm_private.platform_discounts, crm_private.platform_discount_grants, crm_private.platform_grants, crm_private.platform_audit from public, anon, authenticated;
grant all on crm_private.platform_allowlist, crm_private.platform_staff, crm_private.platform_plans, crm_private.platform_discounts, crm_private.platform_discount_grants, crm_private.platform_grants, crm_private.platform_audit to service_role;

create or replace function crm_private.platform_admin(p_action text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 mail text;
 staff_role text;
 aid uuid;
 q text;
 plan crm_private.platform_plans%rowtype;
 discount crm_private.platform_discounts%rowtype;
 academy public.academies%rowtype;
 list_price integer;
 amount integer;
 span integer;
 months integer;
 extra integer;
 discount_used uuid;
 base_ts timestamptz;
 ends_at timestamptz;
 uses integer;
 slug_value text;
 note text;
 target_email text;
 target_role text;
 owners integer;
begin
 if actor is null then return jsonb_build_object('error','Inicia sesión'); end if;
 select lower(email) into mail from auth.users where id=actor and email_confirmed_at is not null;
 if mail is null then return jsonb_build_object('error','Confirma tu correo'); end if;
 select role into staff_role from crm_private.platform_allowlist where email=mail;
 if staff_role is not null then
  insert into crm_private.platform_staff(user_id, email, role) values(actor, mail, staff_role)
  on conflict(user_id) do update set email=excluded.email, role=excluded.role, claimed_at=now();
 else
  select role into staff_role from crm_private.platform_staff where user_id=actor;
 end if;
 if staff_role is null then return jsonb_build_object('error','Sin acceso de plataforma'); end if;

 if p_action='session' then
  return jsonb_build_object(
   'role', staff_role,
   'email', mail,
   'counts', jsonb_build_object(
    'accounts', (select count(*) from public.academies),
    'active', (select count(*) from public.academies where paid_until > now() or created_at + interval '30 days' > now()),
    'pages', (select count(*) from public.crm_portal_profiles where published),
    'discounts', (select count(*) from crm_private.platform_discounts where active)
   ),
   'plans', coalesce((select jsonb_agg(to_jsonb(p) order by p.recommended desc, p.price) from crm_private.platform_plans p), '[]'::jsonb),
   'discounts', coalesce((select jsonb_agg(to_jsonb(d) - 'created_by' order by d.active desc, d.code) from crm_private.platform_discounts d), '[]'::jsonb),
   'staff', case when staff_role='owner' then coalesce((select jsonb_agg(jsonb_build_object('email', s.email, 'role', s.role, 'claimed_at', s.claimed_at) order by s.role, s.email) from crm_private.platform_staff s), '[]'::jsonb) else '[]'::jsonb end
  );
 end if;

 q := lower(left(btrim(coalesce(p_data->>'q','')), 80));
 if p_action='accounts' then
  return jsonb_build_object('accounts', coalesce((select jsonb_agg(to_jsonb(t)) from (
   select a.id, a.name, a.city, a.country, a.created_at, a.paid_until, a.contact_email,
    (select lower(u.email) from auth.users u where u.id=a.created_by) as owner_email,
    (select count(*) from public.crm_students s where s.academy_id=a.id) as students,
    p.slug, coalesce(p.published, false) as published,
    (a.paid_until > now()) as paid,
    (a.created_at + interval '30 days' > now()) as trial
   from public.academies a
   left join public.crm_portal_profiles p on p.academy_id=a.id
   where q='' or position(q in lower(concat_ws(' ', a.name, a.city, a.country, a.contact_email, p.slug, (select lower(u.email) from auth.users u where u.id=a.created_by)))) > 0
   order by a.created_at desc
   limit 80
  ) t), '[]'::jsonb));
 end if;

 if p_action='pages' then
  return jsonb_build_object('pages', coalesce((select jsonb_agg(to_jsonb(t)) from (
   select a.id as academy_id, a.name, a.city, p.slug, coalesce(p.published, false) as published,
    coalesce(p.description, '') as description, coalesce(p.show_prices, false) as show_prices,
    coalesce(p.promotion, '') as promotion, p.promotion_until
   from public.academies a
   left join public.crm_portal_profiles p on p.academy_id=a.id
   where q='' or position(q in lower(concat_ws(' ', a.name, a.city, p.slug))) > 0
   order by coalesce(p.published, false) desc, a.name
   limit 80
  ) t), '[]'::jsonb));
 end if;

 if p_action='account' then
  aid := (p_data->>'academy_id')::uuid;
  select * into academy from public.academies where id=aid;
  if not found then return jsonb_build_object('error','Academia no encontrada'); end if;
  return jsonb_build_object(
   'account', jsonb_build_object('id', academy.id, 'name', academy.name, 'city', academy.city, 'country', academy.country, 'created_at', academy.created_at, 'paid_until', academy.paid_until, 'contact_email', academy.contact_email, 'student_range', academy.student_range, 'trial_until', academy.created_at + interval '30 days'),
   'members', coalesce((select jsonb_agg(jsonb_build_object('role', m.role, 'email', lower(u.email), 'name', coalesce(u.raw_user_meta_data->>'full_name','')) order by m.role, u.email) from public.academy_members m join auth.users u on u.id=m.user_id where m.academy_id=aid), '[]'::jsonb),
   'page', (select jsonb_build_object('slug', p.slug, 'published', p.published, 'description', p.description, 'show_prices', p.show_prices, 'promotion', p.promotion, 'promotion_until', p.promotion_until) from public.crm_portal_profiles p where p.academy_id=aid),
   'subscription', (select jsonb_build_object('status', s.status, 'amount', s.amount, 'paid_until', s.paid_until) from public.crm_subscriptions s where s.academy_id=aid and s.kind='platform' and s.status not in ('cancelled','failed') limit 1),
   'discount', (select jsonb_build_object('id', d.id, 'code', d.code, 'name', d.name, 'kind', d.kind, 'value', d.value) from crm_private.platform_discount_grants g join crm_private.platform_discounts d on d.id=g.discount_id where g.academy_id=aid and g.revoked_at is null),
   'grants', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'plan_name', g.plan_name, 'list_price', g.list_price, 'amount', g.amount, 'months', g.months, 'ends_at', g.ends_at, 'revoked_at', g.revoked_at, 'note', g.note, 'active', g.revoked_at is null and g.ends_at > now()) order by g.created_at desc) from crm_private.platform_grants g where g.academy_id=aid), '[]'::jsonb)
  );
 end if;

 if staff_role='owner' and p_action='grant-staff' then
  target_email := lower(btrim(p_data->>'email'));
  target_role := p_data->>'role';
  if target_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or target_role not in ('owner','operator') then return jsonb_build_object('error','Correo o rol inválido'); end if;
  if target_email=mail and target_role<>'owner' and (select count(*) from crm_private.platform_staff where role='owner') <= 1 then return jsonb_build_object('error','Debe quedar al menos un propietario'); end if;
  insert into crm_private.platform_allowlist(email, role) values(target_email, target_role)
  on conflict(email) do update set role=excluded.role;
  insert into crm_private.platform_staff(user_id, email, role)
   select u.id, target_email, target_role from auth.users u where lower(u.email)=target_email and u.email_confirmed_at is not null
  on conflict(user_id) do update set role=excluded.role, email=excluded.email;
  insert into crm_private.platform_audit(actor, action, payload) values(actor, p_action, jsonb_build_object('email', target_email, 'role', target_role));
  return jsonb_build_object('ok', true);
 end if;
 if staff_role='owner' and p_action='revoke-staff' then
  target_email := lower(btrim(p_data->>'email'));
  select count(*) into owners from crm_private.platform_staff where role='owner';
  if exists(select 1 from crm_private.platform_staff where email=target_email and role='owner') and owners <= 1 then return jsonb_build_object('error','Debe quedar al menos un propietario'); end if;
  delete from crm_private.platform_staff where email=target_email;
  delete from crm_private.platform_allowlist where email=target_email;
  insert into crm_private.platform_audit(actor, action, payload) values(actor, p_action, jsonb_build_object('email', target_email));
  return jsonb_build_object('ok', true);
 end if;
 if p_action in ('grant-staff','revoke-staff') then return jsonb_build_object('error','Solo un propietario puede gestionar el equipo'); end if;

 if p_action='save-plan' then
  if coalesce(p_data->>'plan_id','') !~ '^[a-z][a-z0-9-]{1,31}$' or length(btrim(p_data->>'name')) not between 2 and 80 then return jsonb_build_object('error','Revisa el identificador y el nombre'); end if;
  if (p_data->>'price')::integer not between 1 and 10000000 or (p_data->>'students')::integer not between 1 and 100000 or p_data->>'active' not in ('true','false') or p_data->>'recommended' not in ('true','false') then return jsonb_build_object('error','Revisa precio, cupo y estado'); end if;
  if p_data->>'recommended'='true' then update crm_private.platform_plans set recommended=false, updated_at=now() where recommended; end if;
  insert into crm_private.platform_plans(id, name, price, students, active, recommended)
  values(p_data->>'plan_id', btrim(p_data->>'name'), (p_data->>'price')::integer, (p_data->>'students')::integer, p_data->>'active'='true', p_data->>'recommended'='true')
  on conflict(id) do update set name=excluded.name, price=excluded.price, students=excluded.students, active=excluded.active, recommended=excluded.recommended, updated_at=now();
  insert into crm_private.platform_audit(actor, action, payload) values(actor, p_action, p_data);
  return jsonb_build_object('ok', true);
 end if;
 if p_action='archive-plan' then
  if coalesce(p_data->>'plan_id','') !~ '^[a-z][a-z0-9-]{1,31}$' then return jsonb_build_object('error','Plan inválido'); end if;
  update crm_private.platform_plans set active=false, recommended=false, updated_at=now() where id=p_data->>'plan_id';
  if not found then return jsonb_build_object('error','Plan no encontrado'); end if;
  insert into crm_private.platform_audit(actor, action, payload) values(actor, p_action, p_data);
  return jsonb_build_object('ok', true);
 end if;

 if p_action='save-discount' then
  if coalesce(p_data->>'code','') !~ '^[A-Z0-9][A-Z0-9-]{2,31}$' or length(btrim(p_data->>'name')) not between 2 and 80 or p_data->>'kind' not in ('percent','fixed','months') then return jsonb_build_object('error','Revisa código, nombre y tipo'); end if;
  if (p_data->>'kind'='percent' and (p_data->>'value')::integer not between 1 and 100) or (p_data->>'kind'='months' and (p_data->>'value')::integer not between 1 and 12) or (p_data->>'kind'='fixed' and (p_data->>'value')::integer not between 1 and 10000000) then return jsonb_build_object('error','Valor de descuento inválido'); end if;
  if length(coalesce(p_data->>'note','')) > 240 or p_data->>'active' not in ('true','false') then return jsonb_build_object('error','Revisa la nota y el estado'); end if;
  if coalesce(p_data->>'starts_on','') <> '' and p_data->>'starts_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return jsonb_build_object('error','Fecha de inicio inválida'); end if;
  if coalesce(p_data->>'ends_on','') <> '' and p_data->>'ends_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return jsonb_build_object('error','Fecha de término inválida'); end if;
  if p_data ? 'discount_id' and coalesce(p_data->>'discount_id','') <> '' then
   update crm_private.platform_discounts set code=p_data->>'code', name=btrim(p_data->>'name'), kind=p_data->>'kind', value=(p_data->>'value')::integer, active=p_data->>'active'='true', starts_on=nullif(p_data->>'starts_on','')::date, ends_on=nullif(p_data->>'ends_on','')::date, max_redemptions=nullif(p_data->>'max_redemptions','')::integer, note=coalesce(p_data->>'note','') where id=(p_data->>'discount_id')::uuid;
   if not found then return jsonb_build_object('error','Descuento no encontrado'); end if;
  else
   insert into crm_private.platform_discounts(code, name, kind, value, active, starts_on, ends_on, max_redemptions, note, created_by)
   values(p_data->>'code', btrim(p_data->>'name'), p_data->>'kind', (p_data->>'value')::integer, p_data->>'active'='true', nullif(p_data->>'starts_on','')::date, nullif(p_data->>'ends_on','')::date, nullif(p_data->>'max_redemptions','')::integer, coalesce(p_data->>'note',''), actor);
  end if;
  insert into crm_private.platform_audit(actor, action, payload) values(actor, p_action, p_data);
  return jsonb_build_object('ok', true);
 end if;
 if p_action='archive-discount' then
  update crm_private.platform_discounts set active=false where id=(p_data->>'discount_id')::uuid;
  if not found then return jsonb_build_object('error','Descuento no encontrado'); end if;
  insert into crm_private.platform_audit(actor, action, payload) values(actor, p_action, p_data);
  return jsonb_build_object('ok', true);
 end if;

 aid := nullif(p_data->>'academy_id','')::uuid;
 if p_action in ('apply-discount','remove-discount','assign-membership','revoke-membership','save-page') then
  if aid is null or not exists(select 1 from public.academies where id=aid) then return jsonb_build_object('error','Academia inválida'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(aid::text, 91011));
 end if;

 if p_action='apply-discount' then
  select * into discount from crm_private.platform_discounts where id=(p_data->>'discount_id')::uuid and active;
  if not found then return jsonb_build_object('error','Descuento no disponible'); end if;
  if discount.starts_on is not null and discount.starts_on > current_date then return jsonb_build_object('error','El descuento aún no comienza'); end if;
  if discount.ends_on is not null and discount.ends_on < current_date then return jsonb_build_object('error','El descuento ya venció'); end if;
  update crm_private.platform_discount_grants set revoked_at=now() where academy_id=aid and revoked_at is null;
  insert into crm_private.platform_discount_grants(academy_id, discount_id, applied_by) values(aid, discount.id, actor);
  insert into crm_private.platform_audit(actor, action, academy_id, payload) values(actor, p_action, aid, p_data);
  return jsonb_build_object('ok', true);
 end if;
 if p_action='remove-discount' then
  update crm_private.platform_discount_grants set revoked_at=now() where academy_id=aid and revoked_at is null;
  insert into crm_private.platform_audit(actor, action, academy_id, payload) values(actor, p_action, aid, p_data);
  return jsonb_build_object('ok', true);
 end if;

 if p_action='assign-membership' then
  select * into plan from crm_private.platform_plans where id=p_data->>'plan_id' and active;
  if not found then return jsonb_build_object('error','Membresía no disponible'); end if;
  months := coalesce(nullif(p_data->>'months','')::integer, 1);
  if months not between 1 and 24 or length(coalesce(p_data->>'note','')) > 240 then return jsonb_build_object('error','Revisa los meses y la nota'); end if;
  list_price := plan.price; amount := list_price; extra := 0; discount_used := null;
  if coalesce(p_data->>'discount_id','') <> '' then
   select * into discount from crm_private.platform_discounts where id=(p_data->>'discount_id')::uuid and active;
   if not found then return jsonb_build_object('error','Descuento no disponible'); end if;
   if (discount.starts_on is not null and discount.starts_on > current_date) or (discount.ends_on is not null and discount.ends_on < current_date) then return jsonb_build_object('error','El descuento no está vigente'); end if;
   select count(*) into uses from crm_private.platform_grants where discount_id=discount.id and revoked_at is null;
   if discount.max_redemptions is not null and uses >= discount.max_redemptions then return jsonb_build_object('error','Ese descuento ya alcanzó su límite'); end if;
   if discount.kind='percent' then amount := greatest(0, list_price - (list_price * discount.value / 100));
   elsif discount.kind='fixed' then amount := greatest(0, list_price - discount.value);
   else extra := discount.value; end if;
   discount_used := discount.id;
  end if;
  span := months + extra;
  select * into academy from public.academies where id=aid for update;
  base_ts := greatest(now(), coalesce(academy.paid_until, now()));
  ends_at := base_ts + pg_catalog.make_interval(months => span);
  insert into crm_private.platform_grants(academy_id, plan_id, plan_name, list_price, amount, discount_id, months, starts_at, ends_at, note, created_by)
  values(aid, plan.id, plan.name, list_price, amount, discount_used, span, base_ts, ends_at, btrim(coalesce(p_data->>'note','')), actor);
  update public.academies set paid_until=ends_at where id=aid;
  insert into crm_private.platform_audit(actor, action, academy_id, payload) values(actor, p_action, aid, p_data || jsonb_build_object('amount', amount, 'ends_at', ends_at));
  return jsonb_build_object('ok', true, 'amount', amount, 'ends_at', ends_at);
 end if;

 if p_action='revoke-membership' then
  if coalesce(p_data->>'grant_id','') <> '' then
   update crm_private.platform_grants set revoked_at=now() where id=(p_data->>'grant_id')::uuid and academy_id=aid and revoked_at is null;
   if not found then return jsonb_build_object('error','Asignación no encontrada'); end if;
  else
   update crm_private.platform_grants set revoked_at=now() where academy_id=aid and revoked_at is null;
  end if;
  update public.academies a set paid_until=(
   select max(v) from (
    select max(g.ends_at) as v from crm_private.platform_grants g where g.academy_id=a.id and g.revoked_at is null and g.ends_at > now()
    union all
    select max(s.paid_until) from public.crm_subscriptions s where s.academy_id=a.id and s.kind='platform' and s.status in ('authorized','paused','pending')
   ) coverage
  ) where a.id=aid;
  insert into crm_private.platform_audit(actor, action, academy_id, payload) values(actor, p_action, aid, p_data);
  return jsonb_build_object('ok', true);
 end if;

 if p_action='save-page' then
  slug_value := lower(btrim(coalesce(p_data->>'slug','')));
  if slug_value !~ '^[a-z0-9][a-z0-9-]{2,59}$' or length(coalesce(p_data->>'description','')) > 1000 or length(coalesce(p_data->>'promotion','')) > 140 or p_data->>'published' not in ('true','false') or p_data->>'show_prices' not in ('true','false') then return jsonb_build_object('error','Revisa el enlace y el contenido'); end if;
  if coalesce(p_data->>'promotion','') <> '' and coalesce(p_data->>'promotion_until','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return jsonb_build_object('error','Incluye una fecha de término para la promoción'); end if;
  if exists(select 1 from public.crm_portal_profiles where slug=slug_value and academy_id <> aid) then return jsonb_build_object('error','Ese enlace ya está en uso'); end if;
  insert into public.crm_portal_profiles(academy_id, slug, published, description, show_prices, promotion, promotion_until)
  values(aid, slug_value, p_data->>'published'='true', btrim(coalesce(p_data->>'description','')), p_data->>'show_prices'='true', btrim(coalesce(p_data->>'promotion','')), nullif(p_data->>'promotion_until','')::date)
  on conflict(academy_id) do update set slug=excluded.slug, published=excluded.published, description=excluded.description, show_prices=excluded.show_prices, promotion=excluded.promotion, promotion_until=excluded.promotion_until;
  insert into crm_private.platform_audit(actor, action, academy_id, payload) values(actor, p_action, aid, jsonb_build_object('slug', slug_value, 'published', p_data->>'published'));
  return jsonb_build_object('ok', true);
 end if;

 return jsonb_build_object('error','Solicitud inválida');
exception
 when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or check_violation then
  return jsonb_build_object('error','Revisa los datos enviados');
 when unique_violation then
  return jsonb_build_object('error','Ese identificador o código ya existe');
end $$;

revoke all on function crm_private.platform_admin(text, jsonb) from public, anon;
grant execute on function crm_private.platform_admin(text, jsonb) to authenticated;
create or replace function public.crm_platform_admin(p_action text, p_data jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select crm_private.platform_admin(p_action, p_data) $$;
revoke all on function public.crm_platform_admin(text, jsonb) from public, anon;
grant execute on function public.crm_platform_admin(text, jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
