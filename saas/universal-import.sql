-- Universal imports. Private audit and confirmed payer associations; no raw files stored.
create table if not exists crm_private.import_batches(
 academy_id uuid not null references public.academies on delete cascade,
 id uuid not null, actor uuid references auth.users on delete set null,
 kind text not null, created_at timestamptz not null default now(),
 result jsonb not null, fingerprint text not null, primary key(academy_id,id)
);
create table if not exists crm_private.import_payers(
 academy_id uuid not null references public.academies on delete cascade,
 payer_key text not null check(payer_key ~ '^[a-f0-9]{64}$'),
 student_id uuid not null references public.crm_students on delete cascade,
 confirmed_at timestamptz not null default now(), primary key(academy_id,payer_key,student_id)
);
alter table crm_private.import_batches enable row level security;
alter table crm_private.import_payers enable row level security;
revoke all on crm_private.import_batches,crm_private.import_payers from public,anon,authenticated;
create index if not exists import_history on crm_private.import_batches(academy_id,created_at desc);
create or replace function public.crm_universal_import(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare aid uuid:=(p_data->>'academy_id')::uuid; actor uuid:=auth.uid(); batch uuid; kind text:=p_data->>'kind'; items jsonb:=p_data->'items'; item jsonb; res jsonb; n int:=0; dup int:=0; nm text; amount int; dt timestamptz; cid uuid; sid uuid; state text; old_state text; capacity int; signature text; prior_signature text; discipline_name text; rank_name text;
begin
 if actor is null or not exists(select 1 from public.academy_members where academy_id=aid and user_id=actor and role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso');end if;
 if p_action='history' then return coalesce((select jsonb_agg(to_jsonb(x)) from (select b.id,b.kind,b.created_at,b.result,b.actor from crm_private.import_batches b where b.academy_id=aid order by b.created_at desc limit 30)x),'[]');end if;
 if p_action='payers' then if jsonb_typeof(p_data->'keys') is distinct from 'array' or jsonb_array_length(p_data->'keys')>200 then return jsonb_build_object('error','Lista inválida');end if; return coalesce((select jsonb_agg(to_jsonb(x)) from (select payer_key,student_id from crm_private.import_payers where academy_id=aid and payer_key in(select value from jsonb_array_elements_text(p_data->'keys')) limit 1000)x),'[]');end if;
 if not exists(select 1 from public.academies where id=aid and (paid_until>now() or created_at+interval '30 days'>now())) then return jsonb_build_object('error','Membresía pendiente');end if;
 if p_action is distinct from 'commit' or kind is null or kind not in ('students','transfers','classes','plans','attendance','expenses','grades') or jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 200 then return jsonb_build_object('error','Lote inválido');end if;
 batch:=(p_data->>'batch')::uuid;if batch is null then return jsonb_build_object('error','Falta identificador de lote');end if;
 perform pg_advisory_xact_lock(hashtextextended(aid::text,9832));
 signature:=md5(kind||items::text); select result,fingerprint into res,prior_signature from crm_private.import_batches where academy_id=aid and id=batch;
 if found then if prior_signature<>signature then return jsonb_build_object('error','Lote ya registrado con otros datos. Revisa historial.');end if; return res||jsonb_build_object('replayed',true);end if;
 if kind='students' then
  res:=crm_private.bulk_operations('import',jsonb_build_object('academy_id',aid,'students',items));
 elsif kind='transfers' then
  res:=public.crm_match_transfers('confirm',jsonb_build_object('academy_id',aid,'items',items));
  if not (res?'error') then
   for item in select value from jsonb_array_elements(items) loop
    if item->>'remember'='true' and item->>'payer_key' ~ '^[a-f0-9]{64}$' then
     insert into crm_private.import_payers(academy_id,payer_key,student_id) values(aid,item->>'payer_key',(item->>'student')::uuid) on conflict do nothing;
    end if;
   end loop;
  end if;
 else
  for item in select value from jsonb_array_elements(items) loop
   nm:=trim(item->>'name'); amount:=nullif(item->>'amount','')::int;
   if kind='plans' then
    if not coalesce(length(nm) between 2 and 100 and amount between 1 and 10000000,false) then raise exception 'invalid';end if;
    if exists(select from public.crm_plans where academy_id=aid and lower(trim(name))=lower(nm)) then dup:=dup+1;continue;end if;
    insert into public.crm_plans(academy_id,name,price) values(aid,nm,amount);
   elsif kind='classes' then
    dt:=(item->>'starts_at')::timestamptz;capacity:=(item->>'capacity')::int;
    if not coalesce(length(nm) between 2 and 100 and capacity between 1 and 500 and dt>now() and dt<now()+interval '1 year',false) then raise exception 'invalid';end if;
    if exists(select from public.crm_classes where academy_id=aid and lower(trim(name))=lower(nm) and starts_at=dt) then dup:=dup+1;continue;end if;
    insert into public.crm_classes(academy_id,name,starts_at,capacity) values(aid,nm,dt,capacity);
   elsif kind='attendance' then
    cid:=(item->>'class_id')::uuid;sid:=(item->>'student_id')::uuid;state:=item->>'status';
    if not coalesce(state in ('present','absent'),false) then raise exception 'invalid';end if;
    select b.attendance_status into old_state from public.crm_bookings b join public.crm_classes c on c.id=b.class_id and c.academy_id=aid join public.crm_students s on s.id=b.student_id and s.academy_id=aid where b.academy_id=aid and b.class_id=cid and b.student_id=sid and c.starts_at<=now() for update of b;
    if not found then raise exception 'invalid';end if;
    if old_state=state then dup:=dup+1;continue;end if;
    if old_state is distinct from 'unmarked' then raise exception 'invalid';end if;
    update public.crm_bookings set attendance_status=state where academy_id=aid and class_id=cid and student_id=sid;
   elsif kind='grades' then
    sid:=(item->>'student_id')::uuid;discipline_name:=trim(item->>'discipline');rank_name:=trim(item->>'rank');
    if not coalesce(length(rank_name) between 1 and 80 and length(discipline_name) between 1 and 100,false) then raise exception 'invalid';end if;
    select belt_grades->>discipline_name into old_state from public.crm_students where id=sid and academy_id=aid for update;
    if not found then raise exception 'invalid';end if;
    if old_state=rank_name then dup:=dup+1;continue;end if;
    if old_state is not null and old_state<>'' then raise exception 'invalid';end if;
    res:=crm_private.graduations_action('grade',jsonb_build_object('academy_id',aid,'student_id',sid,'discipline',discipline_name,'rank',rank_name));
    if res?'error' then raise exception 'invalid';end if;
   elsif kind='expenses' then
    if not coalesce(length(nm) between 2 and 140 and amount between 1 and 999999999 and item->>'id' is not null,false) then raise exception 'invalid';end if;
    -- Reference-based id is scoped to the academy. Do not update on retry.
    insert into crm_private.expenses(id,academy_id,recorded_by,amount,concept) values((item->>'id')::uuid,aid,actor,amount,nm) on conflict do nothing;
    if not found then dup:=dup+1;continue;end if;
   end if;
   n:=n+1;
  end loop;
  res:=jsonb_build_object('created',n,'skipped',dup);
 end if;
 if res?'error' then return res;end if;
 insert into crm_private.import_batches(academy_id,id,actor,kind,result,fingerprint) values(aid,batch,actor,kind,res,signature);
 return res;
exception when raise_exception or invalid_text_representation or invalid_datetime_format or numeric_value_out_of_range or not_null_violation or check_violation or unique_violation then return jsonb_build_object('error','El lote contiene datos inválidos, duplicados o cambios concurrentes. No se guardó.');
end $$;
revoke all on function public.crm_universal_import(text,jsonb) from public,anon;
grant execute on function public.crm_universal_import(text,jsonb) to authenticated;
