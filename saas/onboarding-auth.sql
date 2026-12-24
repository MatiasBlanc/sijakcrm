-- Additive onboarding support for the current SIJAK schema.
begin;

alter table public.academies
  add column if not exists contact_phone text check (contact_phone is null or length(contact_phone) <= 30);

create table if not exists public.academy_invitations (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[a-f0-9]{64}$'),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists public.academy_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null check (length(full_name) between 2 and 160),
  email text not null check (length(email) between 3 and 254),
  academy_name text not null check (length(academy_name) between 2 and 120),
  phone text check (phone is null or length(phone) <= 30),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create unique index if not exists academy_access_requests_pending_user_idx
  on public.academy_access_requests(user_id, lower(academy_name))
  where status = 'pending';

alter table public.academy_invitations enable row level security;
alter table public.academy_access_requests enable row level security;
revoke all on public.academy_invitations, public.academy_access_requests from public, anon, authenticated;
grant all on public.academy_invitations, public.academy_access_requests to service_role;

create or replace function public.crm_create_academy_onboarding(
  p_user uuid, p_name text, p_city text, p_phone text, p_email text, p_invite_hash text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare aid uuid;
begin
  if p_invite_hash !~ '^[a-f0-9]{64}$' then raise exception 'Código inválido'; end if;
  aid := public.crm_create_academy(
    p_user, p_name, 'Chile', p_city, 'Por definir', 'Aún sin alumnos', p_email
  );
  update public.academies set contact_phone = nullif(p_phone, '') where id = aid;
  insert into public.academy_invitations(academy_id, code_hash, created_by)
  values (aid, p_invite_hash, p_user);
  return aid;
end
$$;

create or replace function public.crm_join_academy(p_user uuid, p_code_hash text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare aid uuid;
begin
  select academy_id into aid from public.academy_invitations
  where code_hash = p_code_hash and revoked_at is null;
  if aid is null then return null; end if;
  insert into public.academy_members(academy_id, user_id, role)
  values (aid, p_user, 'instructor')
  on conflict (academy_id, user_id) do nothing;
  return aid;
end
$$;

create or replace function public.crm_request_academy_access(
  p_user uuid, p_full_name text, p_email text, p_academy_name text, p_phone text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare request_id uuid;
begin
  insert into public.academy_access_requests(user_id, full_name, email, academy_name, phone)
  values (p_user, p_full_name, lower(p_email), p_academy_name, nullif(p_phone, ''))
  on conflict (user_id, (lower(academy_name))) where status = 'pending' do nothing
  returning id into request_id;
  if request_id is null then
    select id into request_id from public.academy_access_requests
    where user_id = p_user and lower(academy_name) = lower(p_academy_name) and status = 'pending';
  end if;
  return request_id;
end
$$;

grant execute on function public.crm_join_academy(uuid, text) to service_role;
grant execute on function public.crm_request_academy_access(uuid, text, text, text, text) to service_role;
revoke all on function public.crm_create_academy_onboarding(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.crm_create_academy_onboarding(uuid, text, text, text, text, text) to service_role;
revoke all on function public.crm_join_academy(uuid, text) from public, anon, authenticated;
revoke all on function public.crm_request_academy_access(uuid, text, text, text, text) from public, anon, authenticated;

commit;
