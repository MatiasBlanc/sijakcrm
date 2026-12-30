create or replace function public.crm_launch(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 aid uuid:=(p_data->>'academy_id')::uuid;
 a public.academies;
 result jsonb;
 title text:=trim(p_data->>'title');
 ages text:=trim(p_data->>'ages');
 price integer:=(p_data->>'price')::int;
 capacity integer:=(p_data->>'capacity')::int;
 first_at timestamp:=(p_data->>'first_at')::timestamp;
begin
 if p_action is distinct from 'launch' or auth.uid() is null or not exists(select 1 from public.academy_members where academy_id=aid and user_id=auth.uid() and role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso');end if;
 select * into a from public.academies where id=aid for update;
 if not found or not coalesce(a.paid_until>now() or a.created_at+interval '720 hours'>now(),false) then return jsonb_build_object('error','Revisa tu membresía.');end if;
 perform pg_advisory_xact_lock(hashtextextended(aid::text,48391));
 if exists(select from public.crm_portal_profiles where academy_id=aid) or exists(select from public.crm_classes where academy_id=aid) or exists(select from public.crm_plans where academy_id=aid) then return jsonb_build_object('error','Ya hay datos guardados. Revisa la agenda, los planes y la página de alumnos.');end if;
 if not coalesce(length(title) between 2 and 80 and length(ages) between 1 and 80 and capacity between 1 and 500 and price between 1 and 10000000 and first_at>timezone('America/Santiago',now()) and first_at<timezone('America/Santiago',now())+interval '1 year',false)
 or exists(select from generate_series(0,3) n where timezone('America/Santiago',timezone('America/Santiago',first_at+interval '7 days'*n))<>first_at+interval '7 days'*n) then return jsonb_build_object('error','Revisa las edades, horario, cupos y precio.');end if;
 if a.discipline='Sin definir' and coalesce(cardinality(a.disciplines),0)<=1 then
  if coalesce(length(trim(p_data->>'sport')),0) not between 2 and 60 or trim(p_data->>'sport')='Sin definir' then return jsonb_build_object('error','Indica tu disciplina.');end if;
  update public.academies set discipline=trim(p_data->>'sport'),disciplines=array[trim(p_data->>'sport')] where id=aid;
 end if;
 result:=public.crm_portal_manage('save',jsonb_build_object('academy_id',aid,'slug',p_data->>'slug','address',p_data->>'address','whatsapp',p_data->>'whatsapp','published',p_data->>'published'='true','show_prices',true,'description','Edades: '||ages||'. '||case when p_data->>'trial'='true' then 'Primera clase de prueba gratuita.' else 'Consulta las condiciones de la primera clase.' end));
 if result->>'ok' is distinct from 'true' then raise exception 'invalid_profile'; end if;
 insert into public.crm_plans(academy_id,name,price) values(aid,'Plan mensual',price);
 insert into public.crm_classes(academy_id,name,capacity,starts_at) select aid,title,capacity,timezone('America/Santiago',first_at+interval '7 days'*n) from generate_series(0,3) n;
 return result;
exception when unique_violation then return jsonb_build_object('error','El enlace ya existe. Elige otro.');
when raise_exception then return jsonb_build_object('error',coalesce(result->>'error','Revisa la configuración.'));
end $$;
revoke all on function public.crm_launch(text,jsonb) from public,anon;
grant execute on function public.crm_launch(text,jsonb) to authenticated;
alter table crm_private.dues add column if not exists transfer_fingerprint text;
create unique index if not exists dues_unique_transfer on crm_private.dues(academy_id,transfer_fingerprint) where transfer_fingerprint is not null;
create or replace function public.crm_match_transfers(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare aid uuid:=(p_data->>'academy_id')::uuid; items jsonb:=p_data->'items'; n integer; result jsonb;
begin
 if p_action is distinct from 'confirm' or auth.uid() is null or not exists(select 1 from public.academy_members where user_id=auth.uid() and academy_id=aid and role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso');end if;
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 200 then return jsonb_build_object('error','Revisa el lote.');end if;
 perform d.id from crm_private.dues d join jsonb_array_elements(items) i on d.id=(i->>'id')::uuid where d.academy_id=aid and d.status='pending' and d.amount=(i->>'amount')::int and d.student_id=(i->>'student')::uuid and i->>'key' ~ '^[0-9a-f]{64}$' order by d.id for update of d;
 get diagnostics n=row_count;
 if n<>jsonb_array_length(items) then return jsonb_build_object('error','Cambió una cuota. Revisa los montos.');end if;
 result:=crm_private.bulk_operations('pay',jsonb_build_object('academy_id',aid,'method','transfer','ids',(select jsonb_agg(i->>'id') from jsonb_array_elements(items)i)));
 if result?'error' then return result;end if;
 update crm_private.dues d set transfer_fingerprint=i->>'key' from jsonb_array_elements(items)i where d.academy_id=aid and d.id=(i->>'id')::uuid;
 return result;
exception when unique_violation then return jsonb_build_object('error','Referencia ya registrada. No se aplicó el lote.');
end $$;
revoke all on function public.crm_match_transfers(text,jsonb) from public,anon;
grant execute on function public.crm_match_transfers(text,jsonb) to authenticated;
