-- WELINK: Eventos.id y ticketsdate.eventid son bigint; la identidad de
-- organizadores/vendedores es auth.users.id, no el id del proyecto comprador.
begin;

-- Sin esto un cliente podría cambiar al dueño del evento o sus precios
-- por la API de tablas, eludiendo los controles de las RPC.
alter table public."Eventos" enable row level security;
alter table public.ticketsdate enable row level security;
alter table public.sociostyle enable row level security;
revoke all on public."Eventos", public.ticketsdate, public.sociostyle, public."Tickets" from anon, authenticated, public;
grant select on public."Eventos", public.ticketsdate, public.sociostyle to anon, authenticated;
grant insert, update, delete on public."Eventos", public.ticketsdate, public.sociostyle to authenticated;
grant select on public."Tickets" to authenticated;
-- Mantener la política observada de Tickets, evaluando la identidad una vez por consulta.
alter policy "Usuarios pueden ver sus propios tickets" on public."Tickets"
  using ("User" = (select auth.uid())::text);
create policy eventos_catalogo on public."Eventos" for select to anon, authenticated using (true);
create policy eventos_crear on public."Eventos" for insert to authenticated
  with check ("ID usuario" = (select auth.uid()));
create policy eventos_editar on public."Eventos" for update to authenticated
  using ("ID usuario" = (select auth.uid())) with check ("ID usuario" = (select auth.uid()));
create policy eventos_eliminar on public."Eventos" for delete to authenticated
  using ("ID usuario" = (select auth.uid()));
create policy entradas_catalogo on public.ticketsdate for select to anon, authenticated using (true);
-- WELINK tiene la política ticketsdate_owner_all, pero con RLS apagada.
drop policy if exists ticketsdate_owner_all on public.ticketsdate;
create policy entradas_crear on public.ticketsdate for insert to authenticated
  with check (exists (select from public."Eventos" e where e.id = eventid and e."ID usuario" = (select auth.uid())));
create policy entradas_editar on public.ticketsdate for update to authenticated
  using (exists (select from public."Eventos" e where e.id = eventid and e."ID usuario" = (select auth.uid())))
  with check (exists (select from public."Eventos" e where e.id = eventid and e."ID usuario" = (select auth.uid())));
create policy entradas_eliminar on public.ticketsdate for delete to authenticated
  using (exists (select from public."Eventos" e where e.id = eventid and e."ID usuario" = (select auth.uid())));
create policy estilos_catalogo on public.sociostyle for select to anon, authenticated using (true);
create policy estilos_crear on public.sociostyle for insert to authenticated
  with check (socioid = (select auth.uid()) and exists (
    select from public."Eventos" e where e.id = eventid and e."ID usuario" = (select auth.uid())
  ));
create policy estilos_eliminar on public.sociostyle for delete to authenticated
  using (socioid = (select auth.uid()));
create policy estilos_editar on public.sociostyle for update to authenticated
  using (socioid = (select auth.uid()))
  with check (socioid = (select auth.uid()) and exists (
    select from public."Eventos" e where e.id = eventid and e."ID usuario" = (select auth.uid())
  ));

-- No agregar este esquema a los esquemas expuestos en PostgREST.
create schema ventas;
revoke all on schema ventas from public, anon, authenticated;
grant usage on schema ventas to anon, authenticated;
create unique index eventos_id_dueno on public."Eventos" (id,"ID usuario");

create table ventas.organizadores (
  id uuid primary key references auth.users(id),
  nombre text not null check (length(btrim(nombre)) between 1 and 80)
);
create table ventas.perfiles (
  id uuid primary key default gen_random_uuid(),
  organizador uuid not null references auth.users(id),
  clave uuid not null,
  nombre text not null check (length(btrim(nombre)) between 1 and 80),
  activo boolean not null default true,
  tipo text not null default 'ninguna',
  valor numeric(16,2),
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  unique (organizador, clave),
  unique (id, organizador),
  check ((tipo='ninguna' and valor is null) or
    (valor is not null and ((tipo='porcentaje' and valor between 0 and 100)
                   or (tipo='fija' and valor between 0 and 99999999999999.99))))
);
create table ventas.titularidades (
  id uuid primary key default gen_random_uuid(),
  perfil uuid not null,
  organizador uuid not null,
  cuenta uuid not null references auth.users(id),
  desde timestamptz not null default clock_timestamp(),
  hasta timestamptz,
  unique(id,perfil),
  foreign key (perfil,organizador) references ventas.perfiles(id,organizador),
  check (hasta is null or hasta>=desde)
);
create unique index titular_actual on ventas.titularidades(perfil) where hasta is null;
create unique index una_cuenta_por_dueno on ventas.titularidades(cuenta,organizador) where hasta is null;
create index periodos_perfil on ventas.titularidades(perfil,organizador);
create index periodos_cuenta on ventas.titularidades(cuenta);
create table ventas.invitaciones (
  id uuid primary key default gen_random_uuid(),
  perfil uuid not null references ventas.perfiles(id),
  huella bytea not null unique,
  creada timestamptz not null default clock_timestamp(),
  vence timestamptz not null,
  revocada timestamptz,
  canjeada timestamptz,
  cuenta uuid references auth.users(id),
  check ((canjeada is null) = (cuenta is null)),
  check (revocada is null or canjeada is null)
);
create unique index invitacion_vigente on ventas.invitaciones(perfil)
  where revocada is null and canjeada is null;
create index historial_invitaciones on ventas.invitaciones(perfil,creada);
create index invitaciones_canjeadas on ventas.invitaciones(cuenta);
create table ventas.intentos (
  cuenta uuid primary key references auth.users(id) on delete cascade,
  inicio timestamptz not null,
  cantidad int not null check (cantidad>0)
);
create table ventas.asignaciones (
  id uuid primary key default gen_random_uuid(),
  organizador uuid not null,
  perfil uuid not null,
  evento bigint not null,
  activa boolean not null default true,
  token text unique check (token ~ '^[a-f0-9]{48}$'),
  modo text not null default 'heredar',
  excepcion numeric(16,2),
  asignada timestamptz not null default now(),
  desactivada timestamptz,
  unique (perfil,evento),
  foreign key (perfil,organizador) references ventas.perfiles(id,organizador),
  foreign key (evento,organizador) references public."Eventos"(id,"ID usuario"),
  check (activa = (desactivada is null)),
  check ((modo in ('heredar','ninguna') and excepcion is null) or
    (excepcion is not null and ((modo='porcentaje' and excepcion between 0 and 100)
                  or (modo='fija' and excepcion between 0 and 99999999999999.99))))
);
create index asignaciones_evento on ventas.asignaciones(evento,organizador);
create index asignaciones_perfil on ventas.asignaciones(perfil,organizador);
create index asignaciones_dueno on ventas.asignaciones(organizador);
alter table ventas.organizadores enable row level security;
alter table ventas.perfiles enable row level security;
alter table ventas.titularidades enable row level security;
alter table ventas.invitaciones enable row level security;
alter table ventas.intentos enable row level security;
alter table ventas.asignaciones enable row level security;
revoke all on all tables in schema ventas from public, anon, authenticated;

-- Las únicas entradas son las RPC autorizadas. Ningún cliente lee digests,
-- titularidades ajenas ni credenciales de cobro mediante la API de tablas.
create function ventas.usuario() returns uuid language plpgsql stable set search_path='' as $$
declare u uuid := auth.uid();
begin
  if u is null or coalesce((nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'is_anonymous')::bool,false) then
    raise exception 'Vendedores: iniciá sesión para continuar.';
  end if;
  return u;
end $$;

create function ventas.identidad(p_dueno uuid) returns text language sql stable set search_path='' as $$
  select coalesce((select nombre from ventas.organizadores where id=p_dueno),
                  'Organizador #' || upper(left(encode(extensions.digest(p_dueno::text,'sha256'),'hex'),10)))
$$;

-- Un único orden de bloqueo por organizador para precios, cambios de equipo
-- y canjes simultáneos. Las reservas solo necesitan locks compartidos de fila.
create function ventas.bloquear(p_dueno uuid) returns void language sql set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended(p_dueno::text,20261212))
$$;
create function ventas.validar(p_tipo text,p_valor numeric) returns void language plpgsql set search_path='' as $$
begin
  if not coalesce(
    (p_tipo='ninguna' and p_valor is null) or
    (p_valor=round(p_valor,2) and ((p_tipo='porcentaje' and p_valor between 0 and 100)
      or (p_tipo='fija' and p_valor between 0 and 99999999999999.99))),false) then
    raise exception 'Vendedores: revisá el tipo y valor de la comisión.';
  end if;
end $$;
create function ventas.validar_precios(p_dueno uuid) returns void language plpgsql set search_path='' as $$
begin
  if exists (
    select from ventas.asignaciones a join ventas.perfiles p on p.id=a.perfil
    join public.ticketsdate d on d.eventid=a.evento
    where a.organizador=p_dueno and a.activa and
      ((a.modo='fija' and a.excepcion>d.precio) or
       (a.modo='heredar' and p.tipo='fija' and p.valor>d.precio))
  ) then
    raise exception 'Vendedores: la comisión fija supera el precio de una entrada.';
  end if;
end $$;
create function ventas.validar_precio_editado() returns trigger language plpgsql security definer set search_path='' as $$
declare dueno uuid;
begin
  select "ID usuario" into dueno from public."Eventos" where id=new.eventid;
  if dueno is not null then
    perform ventas.bloquear(dueno);
    perform ventas.validar_precios(dueno);
  end if;
  return new;
end $$;
create trigger vendedores_validar_precio after insert or update of precio,eventid on public.ticketsdate
  for each row execute function ventas.validar_precio_editado();

create function ventas.organizador(p_nombre text) returns void language plpgsql security definer set search_path='' as $$
begin
  if coalesce(length(btrim(p_nombre)),0) not between 1 and 80 then
    raise exception 'Vendedores: escribí un nombre de hasta 80 caracteres.';
  end if;
  insert into ventas.organizadores(id,nombre) values (ventas.usuario(),btrim(p_nombre))
  on conflict(id) do update set nombre=excluded.nombre;
end $$;

create function ventas.guardar(p_id uuid,p_nombre text,p_tipo text,p_valor numeric,p_clave uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid := ventas.usuario(); resultado uuid;
begin
  perform ventas.bloquear(u);
  if coalesce(length(btrim(p_nombre)),0) not between 1 and 80 then
    raise exception 'Vendedores: escribí un nombre de hasta 80 caracteres.';
  end if;
  perform ventas.validar(p_tipo,p_valor);
  if p_id is null then
    insert into ventas.perfiles(organizador,clave,nombre,tipo,valor)
    values (u,p_clave,btrim(p_nombre),p_tipo,p_valor) on conflict (organizador,clave) do nothing;
    select id into resultado from ventas.perfiles where organizador=u and clave=p_clave
      and nombre=btrim(p_nombre) and tipo=p_tipo and valor is not distinct from p_valor;
    if not found then
      raise exception 'Vendedores: el alta anterior ya se guardó. Revisá el perfil antes de invitar.';
    end if;
  else
    update ventas.perfiles set nombre=btrim(p_nombre),tipo=p_tipo,valor=p_valor,actualizado=now()
    where id=p_id and organizador=u returning id into resultado;
    if not found then raise exception 'Vendedores: perfil no disponible.'; end if;
    perform ventas.validar_precios(u);
  end if;
  return resultado;
end $$;

create function ventas.estado(p_id uuid,p_accion text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid := ventas.usuario();
begin
  perform ventas.bloquear(u);
  perform 1 from ventas.perfiles where id=p_id and organizador=u for update;
  if not found then raise exception 'Vendedores: perfil no disponible.'; end if;
  if p_accion in ('suspender','reactivar') then
    update ventas.perfiles set activo=(p_accion='reactivar'), actualizado=now() where id=p_id;
  elsif p_accion='desvincular' then
    update ventas.titularidades set hasta=clock_timestamp() where perfil=p_id and hasta is null;
    update ventas.asignaciones set token=null where perfil=p_id;
  elsif p_accion is distinct from 'revocar' then
    raise exception 'Vendedores: acción no válida.';
  end if;
  if p_accion in ('desvincular','revocar','suspender') then
    update ventas.invitaciones set revocada=clock_timestamp()
    where perfil=p_id and canjeada is null and revocada is null;
  end if;
end $$;

create function ventas.invitar(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid := ventas.usuario(); codigo text; vencimiento timestamptz;
begin
  perform ventas.bloquear(u);
  if not exists(select from ventas.perfiles where id=p_id and organizador=u and activo)
     or exists(select from ventas.titularidades where perfil=p_id and hasta is null) then
    raise exception 'Vendedores: el perfil no admite invitaciones.';
  end if;
  if (select count(*) from ventas.invitaciones where perfil=p_id and creada>now()-interval '15 min')>=10 then
    raise exception 'Vendedores: esperá 15 minutos para volver a invitar.';
  end if;
  update ventas.invitaciones set revocada=clock_timestamp()
    where perfil=p_id and canjeada is null and revocada is null;
  codigo := encode(extensions.gen_random_bytes(16),'hex');
  vencimiento := clock_timestamp()+interval '72 hours';
  insert into ventas.invitaciones(perfil,huella,vence)
    values (p_id,extensions.digest(codigo,'sha256'),vencimiento);
  return jsonb_build_object('codigo',codigo,'vence',vencimiento);
end $$;

create function ventas.vincular(p_codigo text,p_confirmar boolean) returns jsonb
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
    update ventas.asignaciones set token=encode(extensions.gen_random_bytes(24),'hex')
      where perfil=vendedor.id and activa;
  end if;
  return jsonb_build_object('ok',true,'nombre',vendedor.nombre,'organizador',ventas.identidad(dueno));
end $$;

create function ventas.asignar(p_evento bigint,p_seleccion jsonb) returns void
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
    values (u,r.id,p_evento,case when vinculada then encode(extensions.gen_random_bytes(24),'hex') end,r.modo,r.excepcion)
    on conflict(perfil,evento) do update set activa=true,desactivada=null,
      asignada=case when a.activa then a.asignada else now() end,
      token=case when a.activa then a.token else excluded.token end,
      modo=excluded.modo,excepcion=excluded.excepcion;
  end loop;
  update ventas.asignaciones set activa=false, desactivada=now(), token=null
    where organizador=u and evento=p_evento and activa and not (perfil=any(ids));
  perform ventas.validar_precios(u);
end $$;

-- Resolver sólo devuelve existencia. La reserva toma su propia lectura
-- bloqueante para congelar las condiciones junto con las entradas.
create function ventas.resolver(p_evento bigint,p_token text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select from ventas.asignaciones a join ventas.perfiles p on p.id=a.perfil
    join ventas.titularidades t on t.perfil=p.id and t.hasta is null
    join public."Eventos" e on e.id=a.evento
    where a.evento=p_evento and a.token=p_token and a.activa and p.activo and e.fecha>now()
  )
$$;
create function ventas.snapshot(p_evento bigint,p_token text)
returns table(asignacion uuid,titularidad uuid,tipo text,valor numeric)
language sql set search_path='' as $$
  select a.id,t.id,case when a.modo='heredar' then p.tipo else a.modo end,
    case when a.modo='heredar' then p.valor else a.excepcion end
  from ventas.asignaciones a join ventas.perfiles p on p.id=a.perfil
  join ventas.titularidades t on t.perfil=p.id and t.hasta is null
  where a.evento=p_evento and a.token=p_token and a.activa and p.activo
  for share of p,t,a
$$;
revoke execute on all functions in schema ventas from public, anon, authenticated;

create function public.vendedores_organizador(p_nombre text) returns void
language sql security invoker set search_path='' as $$
  select ventas.organizador(p_nombre)
$$;
revoke all on function public.vendedores_organizador, ventas.organizador from public, anon, authenticated, service_role;
grant execute on function public.vendedores_organizador, ventas.organizador to authenticated;

create function public.vendedores_guardar(p_id uuid, p_nombre text, p_tipo text, p_valor numeric, p_clave uuid) returns uuid
language sql security invoker set search_path='' as $$
  select ventas.guardar(p_id, p_nombre, p_tipo, p_valor, p_clave)
$$;
revoke all on function public.vendedores_guardar, ventas.guardar from public, anon, authenticated, service_role;
grant execute on function public.vendedores_guardar, ventas.guardar to authenticated;

create function public.vendedores_estado(p_id uuid, p_accion text) returns void
language sql security invoker set search_path='' as $$
  select ventas.estado(p_id, p_accion)
$$;
revoke all on function public.vendedores_estado, ventas.estado from public, anon, authenticated, service_role;
grant execute on function public.vendedores_estado, ventas.estado to authenticated;

create function public.vendedores_invitar(p_id uuid) returns jsonb
language sql security invoker set search_path='' as $$
  select ventas.invitar(p_id)
$$;
revoke all on function public.vendedores_invitar, ventas.invitar from public, anon, authenticated, service_role;
grant execute on function public.vendedores_invitar, ventas.invitar to authenticated;

create function public.vendedores_vincular(p_codigo text, p_confirmar boolean) returns jsonb
language sql security invoker set search_path='' as $$
  select ventas.vincular(p_codigo, p_confirmar)
$$;
revoke all on function public.vendedores_vincular, ventas.vincular from public, anon, authenticated, service_role;
grant execute on function public.vendedores_vincular, ventas.vincular to authenticated;

create function public.vendedores_asignar(p_evento bigint, p_seleccion jsonb) returns void
language sql security invoker set search_path='' as $$
  select ventas.asignar(p_evento, p_seleccion)
$$;
revoke all on function public.vendedores_asignar, ventas.asignar from public, anon, authenticated, service_role;
grant execute on function public.vendedores_asignar, ventas.asignar to authenticated;

create function public.vendedores_resolver(p_evento bigint, p_token text) returns boolean
language sql stable security invoker set search_path='' as $$
  select ventas.resolver(p_evento, p_token)
$$;
revoke all on function public.vendedores_resolver, ventas.resolver from public, anon, authenticated, service_role;
grant execute on function public.vendedores_resolver, ventas.resolver to anon, authenticated;
commit;
