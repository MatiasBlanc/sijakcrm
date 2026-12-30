begin;
do $test$
declare owner_id uuid:=gen_random_uuid(); alice uuid:=gen_random_uuid(); bob uuid:=gen_random_uuid(); school uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); cls uuid:=gen_random_uuid(); slug1 text:='qa-'||school::text; t uuid; v jsonb; payload jsonb;
begin
insert into auth.users(id,email,email_confirmed_at) select x,x::text||'@example.invalid',now() from unnest(array[owner_id,alice,bob]) x;
insert into public.academies(id,name,created_by,country,city,discipline,student_range,disciplines) values(school,'Prueba temporal',owner_id,'Chile','Coquimbo','Sin definir','1–20',array['Sin definir']);
insert into public.academy_members values(school,owner_id,'owner') on conflict do nothing;
perform set_config('request.jwt.claim.sub',owner_id::text,true);
v:=public.crm_launch('launch',jsonb_build_object('academy_id',school,'title','Infantil','sport','Karate','ages','8 a 12','capacity',15,'price',30000,'first_at',current_date+7,'slug',slug1,'published',false));
if (select discipline from public.academies where id=school)<>'Karate' or v->>'ok' is distinct from 'true' or (select count(*) from public.crm_classes where academy_id=school)<>4 or (select count(*) from public.crm_plans where academy_id=school)<>1 then raise exception 'launch failure %',v;end if;
if public.crm_launch('launch',jsonb_build_object('academy_id',school)) ->>'error' is null then raise exception 'duplicate';end if;
insert into public.crm_students(academy_id,id,name,email) values(school,a,'Temporal','test@example.invalid');
insert into crm_private.dues(id,academy_id,student_id,amount,due_on,created_by) select x,school,a,30000,current_date,owner_id from unnest(array[b,cls]) x;
v:=public.crm_match_transfers('confirm',jsonb_build_object('academy_id',school,'items',jsonb_build_array(jsonb_build_object('id',b,'student',a,'amount',30000,'key',repeat('a',64)))));
if v->>'registered' is distinct from '1' then raise exception 'payment %',v;end if;
v:=public.crm_match_transfers('confirm',jsonb_build_object('academy_id',school,'items',jsonb_build_array(jsonb_build_object('id',cls,'student',a,'amount',30000,'key',repeat('a',64)))));
if v->>'error' is null or (select status from crm_private.dues where id=cls)<>'pending' then raise exception 'duplicate posted';end if;
end $test$;rollback;
