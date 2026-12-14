begin;
-- Los pagos externos nunca invocan al proveedor. Se aplican a la persona
-- que generó la comisión, incluso si el dueño registra el pago meses después.
create table ventas.liquidaciones (
  id uuid primary key default gen_random_uuid(),
  perfil uuid not null,
  titularidad uuid not null,
  creador uuid not null references auth.users(id),
  moneda text not null default 'ARS' check (moneda='ARS'),
  importe numeric(16,2) not null,
  fecha date not null,
  registrada timestamptz not null default clock_timestamp(),
  nota text check (length(nota)<=200),
  clave uuid not null,
  reversa_de uuid unique references ventas.liquidaciones(id),
  foreign key (titularidad,perfil) references ventas.titularidades(id,perfil),
  foreign key (perfil,creador) references ventas.perfiles(id,organizador),
  unique (creador,clave),
  check ((reversa_de is null and importe>0) or (reversa_de is not null and importe<0))
);
create index liquidaciones_periodo on ventas.liquidaciones(titularidad,perfil);
create index liquidaciones_perfil on ventas.liquidaciones(perfil,creador);
alter table ventas.liquidaciones enable row level security;
revoke all on ventas.liquidaciones from public, anon, authenticated, service_role;

create function ventas.pago(p_id uuid,p_titularidad uuid,p_importe numeric,p_fecha date,
                            p_nota text,p_clave uuid,p_reversa uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  u uuid := ventas.usuario();
  anterior ventas.liquidaciones;
  pendiente numeric;
  monto numeric := p_importe;
  resultado uuid;
begin
  perform ventas.bloquear(u);
  if not exists(select from ventas.titularidades where id=p_titularidad and perfil=p_id and organizador=u) then
    raise exception 'Vendedores: período no disponible.';
  end if;
  select * into anterior from ventas.liquidaciones where creador=u and clave=p_clave;
  if found then
    if anterior.titularidad<>p_titularidad or anterior.reversa_de is distinct from p_reversa
       or anterior.fecha is distinct from p_fecha or anterior.nota is distinct from nullif(btrim(p_nota),'')
       or (p_reversa is null and anterior.importe is distinct from p_importe) then
      raise exception 'Vendedores: ya se registró otro pago con esta referencia.';
    end if;
    return anterior.id;
  end if;
  if p_clave is null or p_fecha is null or not isfinite(p_fecha) or p_fecha>current_date or length(p_nota)>200 then
    raise exception 'Vendedores: revisá la fecha y la referencia del pago.';
  end if;
  if p_reversa is null then
    select coalesce(sum(comision),0) into pendiente from ventas.movimientos where titularidad=p_titularidad;
    pendiente := pendiente - (select coalesce(sum(importe),0) from ventas.liquidaciones where titularidad=p_titularidad);
    if monto is null or monto<=0 or monto<>round(monto,2) or monto>pendiente then
      raise exception 'Vendedores: ingresá un importe positivo que no supere el pendiente de esta cuenta.';
    end if;
  else
    select -importe into monto from ventas.liquidaciones
    where id=p_reversa and titularidad=p_titularidad and creador=u and reversa_de is null;
    if not found or exists(select from ventas.liquidaciones where reversa_de=p_reversa) then
      raise exception 'Vendedores: pago inexistente o ya corregido.';
    end if;
  end if;
  insert into ventas.liquidaciones(perfil,titularidad,creador,importe,fecha,nota,clave,reversa_de)
    values (p_id,p_titularidad,u,monto,p_fecha,nullif(btrim(p_nota),''),p_clave,p_reversa)
    returning id into resultado;
  return resultado;
end $$;

-- No mezclar movimientos con asignaciones al contar perfiles ni con los
-- pagos informados al calcular cuánto queda pendiente.
create function ventas.inicio() returns jsonb language sql stable security definer set search_path='' as $$
  with eventos as (
    select id from public."Eventos" where "ID usuario"=(select ventas.usuario())
  ), equipo as (
    select a.evento, count(*) as asignados, count(*) filter(where p.activo) as activos
    from ventas.asignaciones a join ventas.perfiles p on p.id=a.perfil
    where a.activa and a.evento in (select id from eventos) group by a.evento
  ), saldos as (
    select a.evento, sum(m.cantidad) as entradas, sum(m.importe) as importe,
           count(*) filter(where m.tipo='venta') as ventas
    from ventas.movimientos m join ventas.asignaciones a on a.id=m.asignacion
    where a.evento in (select id from eventos) group by a.evento
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'asignados',coalesce(a.asignados,0),'activos',coalesce(a.activos,0),
    'entradas',coalesce(s.entradas,0),'importe',coalesce(s.importe,0),'ventas',coalesce(s.ventas,0)
  )),'[]') from eventos e left join equipo a on a.evento=e.id left join saldos s on s.evento=e.id
$$;

-- Se comparte la proyección, pero el consumidor no elige el rol, el dueño
-- ni la cuenta. Se filtran las titularidades ANTES de sumar cualquier cifra.
create function ventas.resumen(portal boolean) returns jsonb language sql stable set search_path='' as $$
with
usuario as materialized (select ventas.usuario() as uid),
perfiles as (
  select p.* from ventas.perfiles p cross join usuario u
  where case when portal then exists(
    select from ventas.titularidades t where t.perfil=p.id and t.cuenta=u.uid and t.hasta is null
  ) else p.organizador=u.uid end
),
periodos as (
  select t.* from ventas.titularidades t join perfiles p on p.id=t.perfil cross join usuario u
  where not portal or (t.cuenta=u.uid and t.hasta is null)
),
movimientos as (
  select m.*, t.perfil, a.evento as evento_id
  from ventas.movimientos m join periodos t on t.id=m.titularidad
  join ventas.asignaciones a on a.id=m.asignacion and a.perfil=t.perfil
),
pagos as (
  select l.id,l.perfil,l.titularidad,l.importe,l.fecha,l.reversa_de,l.registrada,
         case when not portal then l.nota end as nota
  from ventas.liquidaciones l join periodos t on t.id=l.titularidad
),
totales as (
  select asignacion, sum(cantidad) as entradas, sum(importe) as importe, sum(comision) as comision,
         sum(importe) filter (where tipo='venta') as bruto,
         -sum(importe) filter (where tipo<>'venta') as devuelto, count(*) filter(where tipo='venta') as ventas
  from movimientos group by asignacion
),
equipo as (
  select a.*,s.entradas,s.importe,s.comision,s.bruto,s.devuelto,s.ventas
  from ventas.asignaciones a join perfiles p on p.id=a.perfil left join totales s on s.asignacion=a.id
  where not portal or a.activa or s.ventas>0
),
catalogo as (
  select e.* from public."Eventos" e cross join usuario u
  where case when portal then e.id in (select evento from equipo) else e."ID usuario"=u.uid end
),
eventos as (
  select e.id,e.nombre,e.fecha,e.imagen,d.precio_minimo,
  case when e.fecha is null then 'Sin fecha'
       when e.fecha<=now() then 'Finalizado'
       when not coalesce(d.disponible,false)
         or e.capacidad <= (select coalesce(sum(o.cantidad),0) from ventas.ocupacion o where o.evento=e.id)
         then 'Sin entradas'
       when not exists(select from public."MercadoPago" where "ID usuario"=e."ID usuario"
                       and mp_user_id is not null and nullif(access_token,'') is not null)
        and not exists(select from public."MercadoPagoCheckoutAPI" where socioid=e."ID usuario"
                       and mp_user_id is not null and nullif(access_token,'') is not null)
         then 'Sin medio de cobro'
       else 'Disponible' end as estado
  from catalogo e
  cross join lateral (
    select min(t.precio) as precio_minimo,
      bool_or(t.n=1 and t.nombre<>'' and t.precio>0 and
              (t.limite is null or t.limite>coalesce(o.cantidad,0))) as disponible
    from (
      select btrim(nombre) nombre,min(precio) precio,min(limite) limite,count(*) n
      from public.ticketsdate where eventid=e.id group by btrim(nombre)
    ) t left join ventas.ocupacion o on o.evento=e.id and o.tipo=t.nombre
  ) d
),
fichas as (
  select p.id,p.nombre,p.activo,p.tipo,p.valor,ventas.identidad(p.organizador) as organizador,
  exists(select from periodos t where t.perfil=p.id and t.hasta is null) as vinculado,
  coalesce((
    select jsonb_agg(to_jsonb(e) || jsonb_build_object(
      'asignado',a.activa,
      'token',case when portal and p.activo and a.activa and e.estado='Disponible' then a.token end,
      'modo',a.modo,'excepcion',a.excepcion,
      'tipo',case when a.modo='heredar' then p.tipo else a.modo end,
      'valor',case when a.modo='heredar' then p.valor else a.excepcion end,
      'entradas',coalesce(a.entradas,0),'importe',coalesce(a.importe,0),
      'bruto',coalesce(a.bruto,0),'devuelto',coalesce(a.devuelto,0),
      'comision',a.comision,'ventas',coalesce(a.ventas,0)
    ) order by (e.estado='Disponible') desc,e.fecha,e.id)
    from equipo a join eventos e on e.id=a.evento where a.perfil=p.id
  ),'[]') as eventos,
  coalesce((
    select jsonb_agg(to_jsonb(m)-'asignacion'-'perfil' order by m.fecha desc)
    from movimientos m where m.perfil=p.id
  ),'[]') as movimientos,
  coalesce((
    select jsonb_agg(to_jsonb(l)-'perfil'-'registrada' order by l.registrada desc)
    from pagos l where l.perfil=p.id
  ),'[]') as pagos,
  coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',t.id,'desde',t.desde,'hasta',t.hasta,
      'generada',(select coalesce(sum(comision),0) from movimientos where titularidad=t.id),
      'pagada',(select coalesce(sum(importe),0) from pagos where titularidad=t.id)
    ) order by t.desde desc) from periodos t where t.perfil=p.id
  ),'[]') as periodos
  from perfiles p
)
select jsonb_build_object('perfiles',coalesce((select jsonb_agg(to_jsonb(f) order by f.nombre,f.id) from fichas f),'[]'))
  || case when portal then '{}'::jsonb else jsonb_build_object(
        'organizador',ventas.identidad((select uid from usuario)),
        'eventos',coalesce((select jsonb_agg(to_jsonb(e) order by e.fecha,e.id) from eventos e),'[]')
     ) end
$$;
revoke all on function ventas.resumen from public,anon,authenticated,service_role;
create function ventas.panel() returns jsonb language sql stable security definer set search_path='' as $$
  select ventas.resumen(false)
$$;
create function ventas.portal() returns jsonb language sql stable security definer set search_path='' as $$
  select ventas.resumen(true)
$$;
create function public.vendedores_pago(p_id uuid, p_titularidad uuid, p_importe numeric, p_fecha date, p_nota text, p_clave uuid, p_reversa uuid) returns uuid
language sql security invoker set search_path='' as $$
  select ventas.pago(p_id, p_titularidad, p_importe, p_fecha, p_nota, p_clave, p_reversa)
$$;
revoke all on function public.vendedores_pago, ventas.pago from public, anon, authenticated, service_role;
grant execute on function public.vendedores_pago, ventas.pago to authenticated;

create function public.vendedores_inicio() returns jsonb
language sql stable security invoker set search_path='' as $$
  select ventas.inicio()
$$;
revoke all on function public.vendedores_inicio, ventas.inicio from public, anon, authenticated, service_role;
grant execute on function public.vendedores_inicio, ventas.inicio to authenticated;

create function public.vendedores_panel() returns jsonb
language sql stable security invoker set search_path='' as $$
  select ventas.panel()
$$;
revoke all on function public.vendedores_panel, ventas.panel from public, anon, authenticated, service_role;
grant execute on function public.vendedores_panel, ventas.panel to authenticated;

create function public.vendedores_portal() returns jsonb
language sql stable security invoker set search_path='' as $$
  select ventas.portal()
$$;
revoke all on function public.vendedores_portal, ventas.portal from public, anon, authenticated, service_role;
grant execute on function public.vendedores_portal, ventas.portal to authenticated;
commit;
