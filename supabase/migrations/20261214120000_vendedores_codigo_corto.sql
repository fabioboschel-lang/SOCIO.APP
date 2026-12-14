begin;
alter table ventas.asignaciones drop constraint asignaciones_token_check,
 add constraint asignaciones_token_check check (token collate "C" ~ '^([a-zA-Z0-9]{7}|[a-f0-9]{48})$');

create function ventas.codigo_corto() returns text language plpgsql volatile set search_path='' as $$
declare
  alfabeto constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  codigo text;
  n int;
begin
  for intento in 1..32 loop
    codigo := '';
    while length(codigo)<7 loop
      n := get_byte(extensions.gen_random_bytes(1),0);
      -- 248 es múltiplo de 62. Descartar los otros bytes evita sesgos.
      if n<248 then codigo := codigo || substr(alfabeto,1+n%62,1); end if;
    end loop;
    -- Reservar el candidato hasta el commit. La restricción UNIQUE sigue vigente.
    if pg_try_advisory_xact_lock(hashtextextended(codigo,714))
       and not exists(select from ventas.asignaciones where token=codigo) then
      return codigo;
    end if;
  end loop;
  raise exception 'No se pudo generar el enlace';
end $$;
revoke all on function ventas.codigo_corto from public,anon,authenticated,service_role;

create or replace function ventas.vincular(p_codigo text,p_confirmar boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  u uuid := ventas.usuario(); huella_codigo bytea; dueno uuid; vendedor ventas.perfiles;
  invitacion uuid; n int;
  invalido constant jsonb := '{"ok":false,"error":"invalido"}';
begin
  -- También se limita la previsualización. Devolver un resultado (en vez de
  -- lanzar una excepción) confirma la cuenta de intentos fallidos.
  insert into ventas.intentos as i(cuenta,inicio,cantidad) values(u,clock_timestamp(),1)
  on conflict(cuenta) do update set
    inicio=case when i.inicio<=now()-interval '15 min' then excluded.inicio else i.inicio end,
    cantidad=case when i.inicio<=now()-interval '15 min' then 1 else least(i.cantidad+1,11) end
  returning cantidad into n;
  if n>10 then return '{"ok":false,"error":"limite"}'; end if;
  if p_codigo is null or length(p_codigo)>64 or lower(btrim(p_codigo)) !~ '^[a-f0-9]{32}$' then return invalido; end if;
  huella_codigo := extensions.digest(lower(btrim(p_codigo)),'sha256');
  select p.organizador into dueno from ventas.invitaciones i join ventas.perfiles p on p.id=i.perfil
  where i.huella=huella_codigo;
  if dueno is null then return invalido; end if;
  perform ventas.bloquear(dueno);
  select id into invitacion from ventas.invitaciones
    where huella=huella_codigo and revocada is null and canjeada is null and vence>clock_timestamp()
    for update;
  if not found then return invalido; end if;
  select * into vendedor from ventas.perfiles where id=(select perfil from ventas.invitaciones where id=invitacion)
    and activo and organizador=dueno for update;
  if not found or exists(select from ventas.titularidades where perfil=vendedor.id and hasta is null) then
    return invalido;
  end if;
  if exists(select from ventas.titularidades where cuenta=u and organizador=dueno and hasta is null) then
    return '{"ok":false,"error":"duplicado"}';
  end if;
  if p_confirmar then
    insert into ventas.titularidades(perfil,organizador,cuenta) values (vendedor.id,dueno,u);
    update ventas.invitaciones set canjeada=clock_timestamp(),cuenta=u where id=invitacion;
    update ventas.asignaciones set token=ventas.codigo_corto()
      where perfil=vendedor.id and activa;
  end if;
  return jsonb_build_object('ok',true,'nombre',vendedor.nombre,'organizador',ventas.identidad(dueno));
end $$;

create or replace function ventas.asignar(p_evento bigint,p_seleccion jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid := ventas.usuario(); r record; ids uuid[] := '{}'; vinculada boolean;
begin
  perform ventas.bloquear(u);
  perform 1 from public."Eventos" where id=p_evento and "ID usuario"=u for key share;
  if not found then raise exception 'Vendedores: evento no disponible.'; end if;
  if jsonb_typeof(p_seleccion) is distinct from 'array' then raise exception 'Vendedores: selección no válida.'; end if;
  for r in select * from jsonb_to_recordset(p_seleccion) as x(id uuid,modo text,excepcion numeric) order by id loop
    if r.id=any(ids) or not exists(select from ventas.perfiles where id=r.id and organizador=u) then
      raise exception 'Vendedores: selección no válida.';
    end if;
    perform ventas.validar(case when r.modo='heredar' then 'ninguna' else r.modo end,r.excepcion);
    ids := array_append(ids,r.id);
    vinculada := exists(select from ventas.titularidades where perfil=r.id and hasta is null);
    insert into ventas.asignaciones as a(organizador,perfil,evento,token,modo,excepcion)
    values (u,r.id,p_evento,case when vinculada then ventas.codigo_corto() end,r.modo,r.excepcion)
    on conflict(perfil,evento) do update set activa=true,desactivada=null,
      asignada=case when a.activa then a.asignada else now() end,
      token=case when a.activa then a.token else excluded.token end,
      modo=excluded.modo,excepcion=excluded.excepcion;
  end loop;
  update ventas.asignaciones set activa=false, desactivada=now(), token=null
    where organizador=u and evento=p_evento and activa and not (perfil=any(ids));
  perform ventas.validar_precios(u);
end $$;


create function ventas.evento_codigo(p_token text) returns text
language sql stable security definer set search_path='' as $$
  select evento::text from ventas.asignaciones
  where token=p_token and ventas.resolver(evento,p_token)
$$;
create function public.vendedores_evento(p_token text) returns text
language sql stable security invoker set search_path='' as $$
  select ventas.evento_codigo(p_token)
$$;
revoke all on function ventas.evento_codigo,public.vendedores_evento from public,anon,authenticated,service_role;
grant execute on function ventas.evento_codigo,public.vendedores_evento to anon,authenticated;
notify pgrst,'reload schema';
commit;
