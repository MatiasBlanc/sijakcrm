-- Prototype-only workspace snapshots, isolated per authenticated account.
-- Run on a NEW sijakCRM project, never on an existing FECHITAT database.
begin;
create table public.sijak_demo_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 1048576),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.sijak_demo_workspaces enable row level security;
revoke all on public.sijak_demo_workspaces from public, anon, authenticated;
grant select, insert, update on public.sijak_demo_workspaces to authenticated;
create policy "read own workspace" on public.sijak_demo_workspaces for select to authenticated using ((select auth.uid()) = owner_id);
create policy "create own workspace" on public.sijak_demo_workspaces for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "update own workspace" on public.sijak_demo_workspaces for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
commit;
