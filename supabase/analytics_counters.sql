-- Aplicar en la base del entorno donde se publiquen los nuevos eventos.
begin;
create schema if not exists passflow_private;
revoke all on schema passflow_private from public;
grant usage on schema passflow_private to anon, authenticated, service_role;

create or replace function passflow_private.increment_analytics_counter(
  p_interface_name text,
  p_interface_version text,
  p_event_name text,
  p_amount integer default 1
)
returns bigint
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if p_interface_version is null or p_interface_version !~ '^v[0-9]{1,4}$' then
    raise exception 'Versión no válida';
  end if;
  if p_amount is distinct from 1 then
    raise exception 'Cantidad no válida';
  end if;
  if not coalesce(case p_interface_name
    when 'session' then p_event_name in ('session_view', 'session_start_click')
    when 'create_name' then p_event_name in ('view', 'name_click', 'name_entered', 'back_click', 'submit_attempt')
    when 'create_schedule' then p_event_name in ('view', 'location_click', 'location_entered', 'back_click', 'submit_attempt', 'hour_changed', 'day_changed', 'month_changed', 'hour_swiped', 'day_swiped', 'month_swiped')
    when 'create_image' then p_event_name in ('view', 'image_picker_click', 'image_selected', 'check_publication_click', 'restart_click', 'published', 'back_click', 'submit_attempt')
    when 'home' then p_event_name in ('view', 'manage_location_click', 'manage_tickets_click', 'manage_date_click', 'purchase_copy_click', 'purchase_copied', 'purchase_link_click', 'scan_copy_click', 'scan_copied', 'scan_link_click', 'edit_click')
    when 'manage_date' then p_event_name in ('view', 'back_click', 'save_click', 'field_click', 'field_changed', 'saved')
    when 'manage_location' then p_event_name in ('view', 'back_click', 'save_click', 'field_click', 'field_changed', 'saved')
    when 'manage_tickets' then p_event_name in ('view', 'back_click', 'save_click', 'ticket_add', 'ticket_remove', 'limit_mode_changed', 'ticket_name_changed', 'ticket_price_changed', 'ticket_limit_changed', 'capacity_changed', 'saved')
    when 'editor' then p_event_name in ('view', 'back_click', 'color_changed', 'font_changed', 'layout_changed', 'save_click', 'saved', 'preview_open', 'edit_open')
    when 'mercadopago' then p_event_name in ('view', 'authorize_pro_click', 'authorize_api_click', 'connected_api', 'connected_pro')
    when 'navigation' then p_event_name in ('home_click', 'create_click', 'mercadopago_click', 'vendedores_click')
    when 'vendedores' then p_event_name in ('view', 'add_click', 'profile_created', 'invite_generated',
      'invite_share_click', 'assignment_saved', 'commission_configured', 'detail_view')
    else false
  end, false) then
    raise exception 'Evento no permitido para esta interfaz';
  end if;
  if p_interface_name <> 'session' and auth.uid() is null then
    raise exception 'Se requiere una sesión autenticada';
  end if;

  insert into public.analytics_counters
    (interface_name, interface_version, event_name, total_count)
  values (p_interface_name, p_interface_version, p_event_name, p_amount)
  on conflict (interface_name, interface_version, event_name)
  do update set total_count =
    public.analytics_counters.total_count + excluded.total_count;

  -- El cliente sólo necesita confirmación. El acumulado es privado.
  return 1;
end;
$function$;

create or replace function public.increment_analytics_counter(
  p_interface_name text, p_interface_version text, p_event_name text, p_amount integer default 1
) returns bigint language sql security invoker set search_path='' as $$
  select passflow_private.increment_analytics_counter(
    p_interface_name, p_interface_version, p_event_name, p_amount
  )
$$;
revoke all on function passflow_private.increment_analytics_counter(text,text,text,integer),
  public.increment_analytics_counter(text,text,text,integer) from public;
grant execute on function passflow_private.increment_analytics_counter(text,text,text,integer),
  public.increment_analytics_counter(text,text,text,integer) to anon, authenticated, service_role;
commit;
