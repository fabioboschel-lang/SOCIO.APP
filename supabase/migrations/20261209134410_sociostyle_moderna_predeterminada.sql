create or replace function public.crear_sociostyle_predeterminado()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.sociostyle (
    eventid, socioid, planilla, tipografia, "color de fondo", apariencia
  ) values (
    new.id, new."ID usuario", 'moderna', 'Arial', '#201a19',
    jsonb_build_object(
      'version', 1,
      'acento', '#ffac73',
      'tipografiaAutomatica', true,
      'encuadre', 'center',
      'boton', 'Comprar entradas'
    )
  );

  return new;
end;
$$;

create function public.guardar_portada_evento(p_eventid bigint, p_imagen text)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with evento_actualizado as (
    update public."Eventos"
    set imagen = p_imagen
    where id = p_eventid and "ID usuario" = (select auth.uid())
    returning id
  )
  select exists (select 1 from evento_actualizado);
$$;

revoke execute on function public.guardar_portada_evento(bigint, text)
  from public, anon;
grant execute on function public.guardar_portada_evento(bigint, text)
  to authenticated;
