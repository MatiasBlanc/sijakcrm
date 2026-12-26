begin;
create extension if not exists pg_cron;
create or replace function crm_private.sync_all_monthly_dues() returns void
language plpgsql security invoker set search_path='' as $$
declare aid uuid;
begin
 for aid in select distinct academy_id from crm_private.plan_assignments where ended_at is null order by academy_id loop
  perform crm_private.sync_monthly_dues(aid,(now() at time zone 'America/Santiago')::date);
 end loop;
end $$;
revoke all on function crm_private.sync_all_monthly_dues() from public,anon,authenticated;
select cron.schedule('sijak-monthly-dues','15 8 * * *','select crm_private.sync_all_monthly_dues()');
commit;
