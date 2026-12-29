-- Manager-only operational dashboard. No outbound communications.
create table crm_private.expenses(
 id uuid primary key, academy_id uuid not null references public.academies on delete cascade,
 recorded_by uuid references auth.users on delete set null, recorded_at timestamptz not null default clock_timestamp(),
 amount integer not null check(amount between 1 and 999999999), concept text not null check(length(concept) between 2 and 140));
alter table crm_private.expenses enable row level security;
revoke all on crm_private.expenses from public,anon,authenticated;
create index expenses_by_academy on crm_private.expenses(academy_id,recorded_at desc);
create or replace function public.crm_operations(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare aid uuid:=(p_data->>'academy_id')::uuid; actor uuid:=auth.uid(); daystart timestamptz:=date_trunc('day',now(),'America/Santiago'); cutoff timestamptz:=now()-interval '30 days';
begin
 if actor is null or not exists(select from public.academy_members m join public.academies a on a.id=m.academy_id where m.academy_id=aid and m.user_id=actor and m.role in ('owner','admin') and (a.paid_until>now() or a.created_at+interval '720 hours'>now())) then return jsonb_build_object('error','Sin acceso vigente.');end if;
 if p_action='expense' then
  if coalesce(p_data->>'amount','') !~ '^[1-9][0-9]{0,8}$' or coalesce(length(trim(p_data->>'concept')),0) not between 2 and 140 or p_data->>'nonce' is null then return jsonb_build_object('error','Revisa el monto y el concepto.');end if;
  insert into crm_private.expenses(id,academy_id,recorded_by,amount,concept) values((p_data->>'nonce')::uuid,aid,actor,(p_data->>'amount')::int,trim(p_data->>'concept')) on conflict(id) do nothing;
 elsif p_action is distinct from 'summary' then return jsonb_build_object('error','Acción no válida.');end if;
 return jsonb_build_object(
 'cost',coalesce((select sum(amount) from crm_private.expenses where academy_id=aid and recorded_at>=daystart),0),
 'expenses',coalesce((select jsonb_agg(x) from (select recorded_at,concept,amount from crm_private.expenses where academy_id=aid and recorded_at>=daystart order by recorded_at desc limit 50)x),'[]'::jsonb),
 'manual',coalesce((select jsonb_object_agg(k.method,k.total) from (select coalesce(method,'other') method,sum(amount) total from crm_private.dues where academy_id=aid and status='paid' and paid_at>=daystart and paid_at<=now() group by 1) k),'{}'::jsonb),
 'card',coalesce((select sum(p.amount) from public.crm_payments p join public.crm_subscriptions s on s.id=p.subscription_id and s.academy_id=p.academy_id where p.academy_id=aid and s.kind='student' and p.status='approved' and p.approved_at between daystart and now()),0),
 'stages',coalesce((select jsonb_object_agg(k.stage,k.total) from (select stage,count(*) total from crm_private.conversations where academy_id=aid group by stage)k),'{}'::jsonb),
 'leads',coalesce((select jsonb_agg(x) from (
 select r.name,r.email,r.phone,c.name class_name,c.starts_at,r.status,
 (select t.stage from crm_private.conversations t join auth.users u on u.id=t.visitor where t.academy_id=aid and lower(u.email)=r.email limit 1) stage,
 (select t.id from crm_private.conversations t join auth.users u on u.id=t.visitor where t.academy_id=aid and lower(u.email)=r.email limit 1) thread,
 exists(select 1 from public.crm_bookings b join public.crm_students s on s.id=b.student_id where b.academy_id=aid and b.class_id=c.id and lower(s.email)=r.email and b.attendance_status='present') attended
 from public.crm_portal_requests r join public.crm_classes c on c.id=r.class_id and c.academy_id=r.academy_id where r.academy_id=aid and r.status in ('pending','accepted') and c.starts_at>=cutoff order by r.created_at desc limit 50)x),'[]'::jsonb),
 'activity',(with visits as (select b.student_id, bool_or(c.starts_at>=cutoff) cur,bool_or(c.starts_at<cutoff) prev from public.crm_bookings b join public.crm_classes c on c.id=b.class_id and c.academy_id=b.academy_id where b.academy_id=aid and b.attendance_status='present' and c.starts_at between now()-interval '60 days' and now() group by b.student_id)
 select jsonb_build_object('previous',count(*) filter(where prev),'retained',count(*) filter(where prev and cur),'active',count(*) filter(where cur)) from visits));
exception when invalid_text_representation then return jsonb_build_object('error','Solicitud inválida.');
end $$;
revoke all on function public.crm_operations(text,jsonb) from public,anon;
grant execute on function public.crm_operations(text,jsonb) to authenticated;

