-- Capacity edits and bookings acquire the same row lock.
create or replace function public.crm_edit_class(p_academy uuid,p_class uuid,p_name text,p_starts_at timestamptz,p_capacity integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.crm_classes where academy_id=p_academy and id=p_class for update;
  if not found then return jsonb_build_object('error','Clase no encontrada'); end if;
  if p_capacity < 1 or p_capacity > 500 or p_capacity < (select count(*) from public.crm_bookings where academy_id=p_academy and class_id=p_class) then
    return jsonb_build_object('error','Los cupos no pueden ser menores que las reservas existentes');
  end if;
  update public.crm_classes set name=p_name, starts_at=p_starts_at,capacity=p_capacity where academy_id=p_academy and id=p_class;
  return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.crm_edit_class(uuid,uuid,text,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.crm_edit_class(uuid,uuid,text,timestamptz,integer) to service_role;
