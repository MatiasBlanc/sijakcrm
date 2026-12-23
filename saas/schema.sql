-- SIJAK SaaS: apply ONLY in a new SIJAK Supabase project.
begin;
create table public.academies (
 id uuid primary key default gen_random_uuid(), name text not null check(length(name) between 2 and 120),
 created_at timestamptz not null default now(), paid_until timestamptz,
 created_by uuid not null references auth.users(id),
 country text not null check(length(country) between 1 and 80), city text not null check(length(city) between 1 and 100),
 discipline text not null check(length(discipline) between 1 and 100),
 student_range text not null check(student_range in ('1–20','21–50','51–100','101–200','Más de 200','Aún sin alumnos')),
 contact_email text check(length(contact_email)<=254)
);
create table public.academy_members (
 academy_id uuid references public.academies on delete cascade, user_id uuid references auth.users(id) on delete cascade,
 role text not null check(role in ('owner','admin','instructor')), primary key(academy_id,user_id)
);
create index academy_members_user_idx on public.academy_members(user_id);
create table public.crm_students (
 id uuid primary key default gen_random_uuid(), academy_id uuid not null references public.academies on delete cascade,
 name text not null check(length(name) between 2 and 120), email text not null check(length(email) between 3 and 254),
 phone text not null default '', created_at timestamptz default now(), unique(academy_id,id)
);
create table public.crm_plans (
 id uuid primary key default gen_random_uuid(), academy_id uuid not null references public.academies on delete cascade,
 name text not null check(length(name) between 2 and 100), price integer not null check(price > 0 and price <= 10000000),
 active boolean not null default true, unique(academy_id,id)
);
create table public.crm_classes (
 id uuid primary key default gen_random_uuid(), academy_id uuid not null references public.academies on delete cascade,
 name text not null, starts_at timestamptz not null, capacity int not null check(capacity between 1 and 500),
 unique(academy_id,id)
);
create table public.crm_bookings (
 academy_id uuid not null references public.academies on delete cascade, class_id uuid not null, student_id uuid not null,
 primary key(class_id,student_id), foreign key(academy_id,class_id) references public.crm_classes(academy_id,id),
 foreign key(academy_id,student_id) references public.crm_students(academy_id,id)
);
create table public.crm_subscriptions (
 id uuid primary key default gen_random_uuid(), academy_id uuid not null references public.academies on delete cascade,
 kind text not null check(kind in ('platform','student')), student_id uuid, plan_id uuid,
 payer_email text not null, amount integer not null check(amount>0), merchant_id text not null,
 provider_id text unique, checkout_url text, status text not null default 'creating'
 check(status in ('creating','pending','authorized','paused','cancelled','failed')),
 paid_until timestamptz, created_at timestamptz default now(),
 foreign key(academy_id,student_id) references public.crm_students(academy_id,id),
 foreign key(academy_id,plan_id) references public.crm_plans(academy_id,id),
 check((kind='platform' and student_id is null and plan_id is null) or
 (kind='student' and student_id is not null and plan_id is not null))
);
create unique index platform_subscription_open on public.crm_subscriptions(academy_id) where kind='platform' and status not in ('cancelled','failed');
create unique index student_subscription_open on public.crm_subscriptions(academy_id,student_id) where kind='student' and status not in ('cancelled','failed');
create table public.crm_payments (
 provider_id text primary key, subscription_id uuid not null references public.crm_subscriptions(id),
 academy_id uuid not null references public.academies(id), amount integer not null,
 status text not null, approved_at timestamptz, provider_updated_at timestamptz not null
);
create table public.crm_mp_connections (
 academy_id uuid primary key references public.academies on delete cascade, merchant_id text unique not null,
 encrypted_tokens text not null, expires_at timestamptz not null
);
create table public.crm_oauth_states (
 state text primary key, academy_id uuid not null references public.academies on delete cascade,
 user_id uuid not null references auth.users(id), expires_at timestamptz not null
);
-- All writes are server-only. No browser role can alter billing, roles, or secrets.
do $$ declare t text; begin
 foreach t in array array['academies','academy_members','crm_students','crm_plans','crm_classes','crm_bookings','crm_subscriptions','crm_payments','crm_mp_connections','crm_oauth_states'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
-- Read-only membership policy; other tables use membership, not client-supplied metadata.
grant select on public.academy_members to authenticated;
create policy own_memberships on public.academy_members for select to authenticated using(user_id=(select auth.uid()));
grant select on public.academies,public.crm_students,public.crm_plans,public.crm_classes,public.crm_bookings,public.crm_subscriptions,public.crm_payments to authenticated;
create policy academy_read on public.academies for select to authenticated using(id in (select academy_id from public.academy_members where user_id=(select auth.uid())));
do $$ declare t text; begin
 foreach t in array array['crm_students','crm_plans','crm_classes','crm_bookings','crm_subscriptions','crm_payments'] loop
 execute format('create policy tenant_read on public.%I for select to authenticated using(academy_id in (select academy_id from public.academy_members where user_id=(select auth.uid())))',t);
 end loop;
end $$;
create function public.crm_create_academy(p_user uuid,p_name text,p_country text,p_city text,p_discipline text,p_student_range text,p_contact_email text) returns uuid language plpgsql security invoker set search_path='' as $$
declare aid uuid;
begin
 insert into public.academies(name,created_by,country,city,discipline,student_range,contact_email) values(p_name,p_user,p_country,p_city,p_discipline,p_student_range,p_contact_email) returning id into aid;
 insert into public.academy_members values(aid,p_user,'owner');
 return aid;
end $$;
create function public.crm_book(p_academy uuid,p_class uuid,p_student uuid) returns void language plpgsql security invoker set search_path='' as $$
declare cap int;
begin
 select capacity into cap from public.crm_classes where id=p_class and academy_id=p_academy for update;
 if not found then raise exception 'Clase no encontrada'; end if;
 if exists(select 1 from public.crm_bookings where class_id=p_class and student_id=p_student) then return; end if;
 if (select count(*) from public.crm_bookings where class_id=p_class)>=cap then raise exception 'Sin cupo'; end if;
 insert into public.crm_bookings values(p_academy,p_class,p_student);
end $$;
-- Transactional, idempotent payment reconciliation. Status changes with older provider timestamps cannot overwrite.
create function public.crm_record_payment(p_subscription uuid,p_provider text,p_amount integer,p_status text,p_approved timestamptz,p_updated timestamptz) returns void language plpgsql security invoker set search_path='' as $$
declare s public.crm_subscriptions%rowtype; expiry timestamptz;
begin
 select * into strict s from public.crm_subscriptions where id=p_subscription for update;
 if p_amount<>s.amount then raise exception 'Importe incorrecto'; end if;
 if exists(select 1 from public.crm_payments where provider_id=p_provider and subscription_id<>s.id) then raise exception 'Pago relacionado con otra suscripción'; end if;
 insert into public.crm_payments(provider_id,subscription_id,academy_id,amount,status,approved_at,provider_updated_at)
 values(p_provider,s.id,s.academy_id,p_amount,p_status,p_approved,p_updated)
 on conflict(provider_id) do update set status=excluded.status,approved_at=excluded.approved_at,provider_updated_at=excluded.provider_updated_at
 where public.crm_payments.subscription_id=excluded.subscription_id and public.crm_payments.provider_updated_at<=excluded.provider_updated_at;
 select max(approved_at+interval '1 month') into expiry from public.crm_payments where subscription_id=s.id and status='approved';
 update public.crm_subscriptions set paid_until=expiry where id=s.id;
 if s.kind='platform' then
  update public.academies set paid_until=(select max(paid_until) from public.crm_subscriptions where academy_id=s.academy_id and kind='platform') where id=s.academy_id;
 end if;
end $$;
revoke all on function public.crm_create_academy(uuid,text,text,text,text,text,text),public.crm_book(uuid,uuid,uuid),public.crm_record_payment(uuid,text,integer,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.crm_create_academy(uuid,text,text,text,text,text,text),public.crm_book(uuid,uuid,uuid),public.crm_record_payment(uuid,text,integer,text,timestamptz,timestamptz) to service_role;
commit;