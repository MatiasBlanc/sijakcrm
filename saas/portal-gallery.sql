-- Private, bounded photos; existing page and directory data remain unchanged.
create table if not exists crm_private.portal_galleries (
 academy_id uuid primary key references public.crm_portal_profiles(academy_id) on delete cascade,
 photos jsonb not null default '[]'::jsonb,
 updated_at timestamptz not null default now(),
 constraint portal_gallery_size check (jsonb_typeof(photos)='array' and jsonb_array_length(photos)<=3 and pg_column_size(photos)<=385000)
);
alter table crm_private.portal_galleries enable row level security;
revoke all on crm_private.portal_galleries from public, anon, authenticated;

create or replace function crm_private.portal_gallery(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare result jsonb; aid uuid; pics jsonb; item text; raw bytea;
begin
 if p_action='read' then
  result:=public.crm_portal_public('read',p_data);
  if result ? 'error' then return result; end if;
  select p.academy_id,g.photos into aid,pics from public.crm_portal_profiles p
  join public.academies a on a.id=p.academy_id
  left join crm_private.portal_galleries g on g.academy_id=p.academy_id
  where p.slug=p_data->>'slug' and p.published
  and (coalesce(a.paid_until>now(),false) or a.created_at+interval '720 hours'>now());
  if aid is null then return jsonb_build_object('error','Página no disponible.'); end if;
  return result || jsonb_build_object('photos',coalesce(pics,case when coalesce(result->>'cover','')<>'' then jsonb_build_array(result->>'cover') else '[]'::jsonb end));
 end if;
 if coalesce(p_action,'') not in ('list','save') or auth.uid() is null then return jsonb_build_object('error','Sin acceso'); end if;
 aid:=(p_data->>'academy_id')::uuid;
 if not exists(select 1 from public.academy_members where academy_id=aid and user_id=auth.uid() and role in ('owner','admin')) then return jsonb_build_object('error','Sin acceso'); end if;
 if p_action='list' then
  result:=public.crm_portal_manage('list',p_data);
  if result ? 'error' then return result; end if;
  select photos into pics from crm_private.portal_galleries where academy_id=aid;
  return result || jsonb_build_object('photos',coalesce(pics,case when coalesce(result->'profile'->>'cover','')<>'' then jsonb_build_array(result->'profile'->>'cover') else '[]'::jsonb end));
 end if;
 if p_data ? 'photos' then
  pics:=p_data->'photos';
  if jsonb_typeof(pics) is distinct from 'array' then return jsonb_build_object('error','Galería inválida.'); end if;
  if jsonb_array_length(pics)>3 or exists(select 1 from jsonb_array_elements(pics) x where jsonb_typeof(x)<>'string') then return jsonb_build_object('error','Puedes publicar hasta tres fotos.'); end if;
  for item in select jsonb_array_elements_text(pics) loop
   if length(item)>120000 or item !~ '^data:image/(webp|png);base64,[A-Za-z0-9+/]+={0,2}$' then return jsonb_build_object('error','Foto inválida o demasiado grande.'); end if;
   raw:=decode(split_part(item,',',2),'base64');
   if not ((item like 'data:image/webp;%' and substring(raw from 1 for 4)=decode('52494646','hex') and substring(raw from 9 for 4)=decode('57454250','hex')) or (item like 'data:image/png;%' and substring(raw from 1 for 8)=decode('89504e470d0a1a0a','hex'))) then return jsonb_build_object('error','Formato de foto inválido.'); end if;
  end loop;
 end if;
 result:=public.crm_portal_manage('save',p_data-'photos');
 if result ? 'error' then return result; end if;
 if p_data ? 'photos' then
  insert into crm_private.portal_galleries(academy_id,photos) values(aid,pics)
  on conflict(academy_id) do update set photos=excluded.photos,updated_at=now();
 end if;
 return result;
exception when invalid_text_representation or invalid_parameter_value then return jsonb_build_object('error','Solicitud inválida.');
end $$;
revoke all on function crm_private.portal_gallery(text,jsonb) from public,anon,authenticated;
grant execute on function crm_private.portal_gallery(text,jsonb) to anon,authenticated;
create or replace function public.crm_portal_gallery(p_action text,p_data jsonb)
returns jsonb language sql security invoker set search_path=''
begin atomic
 select crm_private.portal_gallery(p_action,p_data);
end;
revoke all on function public.crm_portal_gallery(text,jsonb) from public,anon,authenticated;
grant execute on function public.crm_portal_gallery(text,jsonb) to anon,authenticated;
