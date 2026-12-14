-- WELINK. Los dos métodos usan el UUID de external_reference y la misma reserva
-- de 30 minutos. Se conserva la FK de Tickets y la respuesta de Checkout Pro.
-- Ninguna fila anterior se convierte en una venta de un vendedor.
begin;

create table ventas.ordenes (
  orden_id uuid primary key references public.checkout_pro_orders(id),
  metodo text not null check (metodo in ('pro','api')),
  mp_user_id bigint not null check (mp_user_id > 0),
  moneda text not null default 'ARS' check (moneda = 'ARS'),
  lineas jsonb not null check (jsonb_typeof(lineas) = 'array' and jsonb_array_length(lineas) between 1 and 100),
  cantidad integer not null check (cantidad between 1 and 100),
  asignacion uuid references ventas.asignaciones(id),
  titularidad uuid references ventas.titularidades(id),
  comision_tipo text not null check (comision_tipo in ('ninguna','porcentaje','fija')),
  comision_valor numeric,
  comision numeric(14,2),
  check ((asignacion is null) = (titularidad is null)),
  check (
    (comision_tipo = 'ninguna' and comision_valor is null and comision is null) or
    (asignacion is not null and comision_tipo <> 'ninguna'
     and comision_valor is not null and comision_valor >= 0
     and (comision_tipo <> 'porcentaje' or comision_valor <= 100)
     and comision is not null and comision >= 0)
  )
);
create index ordenes_asignacion_idx on ventas.ordenes(asignacion);
create index ordenes_titularidad_idx on ventas.ordenes(titularidad);

-- Cada orden puede generar una venta (acumulado 0) y sucesivas contrapartidas.
-- transaction_amount_refunded es acumulativo. Reprocesar una notificación, o
-- recibir una lectura anterior del proveedor, no genera otro asiento.
create table ventas.apuntes (
  orden_id uuid not null references ventas.ordenes(orden_id),
  reembolsado numeric(14,2) not null check (reembolsado >= 0),
  fecha timestamptz not null default clock_timestamp(),
  tipo text not null check (tipo in ('venta','devolucion','contracargo')),
  cantidad integer not null,
  importe numeric(14,2) not null,
  comision numeric(14,2),
  primary key (orden_id, reembolsado),
  check (
    (tipo = 'venta' and reembolsado = 0 and cantidad > 0 and importe > 0 and comision >= 0) or
    (tipo <> 'venta' and reembolsado > 0 and cantidad <= 0 and importe < 0 and comision <= 0)
  )
);

alter table ventas.ordenes enable row level security;
alter table ventas.apuntes enable row level security;
revoke all on ventas.ordenes, ventas.apuntes from public, anon, authenticated, service_role;

create view ventas.movimientos with (security_invoker = true) as
  select o.asignacion, o.titularidad, a.fecha, a.tipo, a.cantidad, a.importe, a.comision,
         o.comision_tipo, o.comision_valor
  from ventas.ordenes o join ventas.apuntes a using (orden_id)
  where o.asignacion is not null;

-- Una preferencia pro puede tener varios intentos. Una notificación
-- pendiente verificada mantiene el cupo hasta conocer el resultado de ese
-- intento. Un duplicado antiguo nunca reabre un intento ya concluido.
create table ventas.intentos_pago (
  orden_id uuid not null references ventas.ordenes(orden_id),
  pago text not null,
  en_curso boolean not null,
  actualizado timestamptz not null default clock_timestamp(),
  primary key (orden_id,pago)
);
alter table ventas.intentos_pago enable row level security;
revoke all on ventas.intentos_pago from public, anon, authenticated, service_role;

-- El escáner sólo cambia used_at. Los QR usados siguen ocupando su plaza.
create index if not exists tickets_evento_tipo_idx on public."Tickets" ("event-id",tipo);
create view ventas.ocupacion with (security_invoker = true) as
  select t."event-id" as evento, t.tipo, count(*) as cantidad
  from public."Tickets" t
  left join public.checkout_pro_orders o on o.id = t.checkout_pro_order_id
  where t."Estado" = 'sí'
     or (o.status in ('creating','pending') and t."Estado" = o.id::text
       and (o.expires_at > now() or o.payment_id is not null or exists (
         select from ventas.intentos_pago i where i.orden_id=o.id and i.en_curso
       )))
  group by 1,2;
revoke all on ventas.movimientos, ventas.ocupacion from public, anon, authenticated, service_role;

-- Exclusiva de las funciones de pago. El orden de bloqueo es evento -> orden.
-- Sólo la primera reserva elige el vendedor y las condiciones de la venta.
create function ventas.reservar(
  p_id uuid, p_event bigint, p_buyer text, p_items jsonb, p_metodo text, p_token text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  evento public."Eventos"%rowtype;
  compra public.checkout_pro_orders%rowtype;
  detalle ventas.ordenes%rowtype;
  atribucion record;
  item record;
  precio public.ticketsdate%rowtype;
  seleccion jsonb;
  existente boolean;
  ocupadas bigint;
  unidades integer;
  total numeric := 0;
  tarifa numeric;
begin
  if p_id is null or p_event is null or coalesce(btrim(p_buyer), '') = ''
     or p_metodo is null or p_metodo not in ('pro','api')
     or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'Solicitud de compra inválida';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) x
    where jsonb_typeof(x->'tipo') is distinct from 'string'
       or length(btrim(x->>'tipo')) not between 1 and 120
       or jsonb_typeof(x->'cantidad') is distinct from 'number'
       or (x->>'cantidad') !~ '^([1-9][0-9]?|100)$'
  ) then raise exception 'Selección de entradas inválida'; end if;

  select jsonb_agg(to_jsonb(i) order by i.tipo), sum(i.cantidad) into seleccion, unidades
  from (
    select btrim(x->>'tipo') as tipo, sum((x->>'cantidad')::int)::int as cantidad
    from jsonb_array_elements(p_items) x group by 1
  ) i;
  if unidades not between 1 and 100 then raise exception 'Cantidad de entradas inválida'; end if;

  perform pg_advisory_xact_lock(p_event);
  select * into evento from public."Eventos" where id = p_event for share;
  select * into compra from public.checkout_pro_orders where id = p_id for update;
  existente := found;
  if existente then
    if compra.eventid <> p_event or compra.buyer_id <> p_buyer then
      raise exception 'Identificador de compra inválido';
    end if;
    select * into detalle from ventas.ordenes where orden_id = p_id;
    if not found then
      -- Las preferencias Pro anteriores sólo se pueden recuperar, nunca recrear.
      if p_metodo <> 'pro' or compra.status <> 'pending' or compra.init_point is null then
        raise exception 'Compra anterior en curso';
      end if;
    elsif detalle.metodo <> p_metodo or seleccion is distinct from
          (select jsonb_agg(x - 'precio' order by x->>'tipo') from jsonb_array_elements(detalle.lineas) x)
    then
      raise exception 'La selección no coincide con la compra';
    end if;
  else
    if evento."ID usuario" is null or evento.fecha is null or evento.fecha <= now() then
      raise exception 'El evento no está disponible';
    end if;
    if exists (select 1 from public."Tickets" where checkout_pro_order_id is null and "Estado" = p_id::text) then
      raise exception 'Compra anterior en curso';
    end if;

    if p_metodo = 'pro' then
      select mp_user_id into detalle.mp_user_id from public."MercadoPago"
      where "ID usuario" = evento."ID usuario" and nullif(access_token, '') is not null;
    else
      select mp_user_id into detalle.mp_user_id from public."MercadoPagoCheckoutAPI"
      where socioid = evento."ID usuario" and nullif(access_token, '') is not null;
    end if;
    if detalle.mp_user_id is null then raise exception 'Medio de cobro no disponible'; end if;

    select * into atribucion from ventas.snapshot(p_event, p_token);
    detalle.comision_tipo := coalesce(atribucion.tipo, 'ninguna');
    detalle.comision_valor := atribucion.valor;
    detalle.lineas := '[]'::jsonb;

    if evento.capacidad is not null then
      select coalesce(sum(cantidad),0) into ocupadas from ventas.ocupacion oc where oc.evento = p_event;
      if ocupadas + unidades > evento.capacidad then raise exception 'Capacidad insuficiente'; end if;
    end if;
    for item in select * from jsonb_to_recordset(seleccion) as i(tipo text, cantidad int) loop
      select * into strict precio from public.ticketsdate
      where eventid = p_event and btrim(nombre) = item.tipo for share;
      if precio.precio <= 0 or precio.precio >= 'Infinity'::numeric then
        raise exception 'Precio de entrada inválido';
      end if;
      if detalle.comision_tipo = 'fija' and detalle.comision_valor > precio.precio then
        raise exception 'La comisión fija supera el precio de una entrada.';
      end if;
      if precio.limite is not null then
        select coalesce(sum(cantidad),0) into ocupadas from ventas.ocupacion oc
        where oc.evento = p_event and oc.tipo = item.tipo;
        if ocupadas + item.cantidad > precio.limite then
          raise exception 'No hay suficientes entradas de ese tipo';
        end if;
      end if;
      total := total + precio.precio * item.cantidad;
      detalle.lineas := detalle.lineas || jsonb_build_object(
        'tipo',item.tipo, 'cantidad',item.cantidad, 'precio',precio.precio
      );
    end loop;

    -- Base = suma de entradas sin cargos externos. La tarifa de Passflow
    -- de los dos checkouts es independiente de la comisión informativa.
    tarifa := round(total * 0.10, 2);
    if p_metodo = 'api' and (tarifa <= 0 or tarifa >= total) then
      raise exception 'Importe de compra inválido';
    end if;
    detalle.comision := case detalle.comision_tipo
      when 'fija' then round(unidades * detalle.comision_valor, 2)
      when 'porcentaje' then round(total * detalle.comision_valor / 100, 2)
    end;

    insert into public.checkout_pro_orders(id,eventid,buyer_id,socio_id,total,fee)
      values (p_id,p_event,p_buyer,evento."ID usuario",total,tarifa) returning * into compra;
    insert into ventas.ordenes(
      orden_id,metodo,mp_user_id,lineas,cantidad,asignacion,titularidad,comision_tipo,comision_valor,comision
    ) values (
      p_id,p_metodo,detalle.mp_user_id,detalle.lineas,unidades,atribucion.asignacion,atribucion.titularidad,
      detalle.comision_tipo,detalle.comision_valor,detalle.comision
    );
    insert into public."Tickets"("event-id","User","Estado",tipo,checkout_pro_order_id)
      select p_event,p_buyer,p_id::text,i.tipo,p_id
      from jsonb_to_recordset(seleccion) as i(tipo text, cantidad int)
      cross join lateral generate_series(1,i.cantidad);
  end if;

  return jsonb_build_object(
    'existing',existente, 'status',case when compra.status in ('creating','pending') and compra.expires_at <= now() then
                                      case when compra.payment_id is not null or exists (
                                        select from ventas.intentos_pago i where i.orden_id=compra.id and i.en_curso
                                      ) then 'processing' else 'expired' end
                                    else compra.status end,
    'init_point',compra.init_point,'total',compra.total,'fee',compra.fee,'socio_id',compra.socio_id,
    'mp_user_id',detalle.mp_user_id::text,'created_at',compra.created_at,'expires_at',compra.expires_at,
    'nombre',evento.nombre,'payment_id',compra.payment_id,'cantidad',unidades
  );
end;
$$;

-- Checkout API anterior: el UUID estaba sólo en Tickets.Estado y los tickets
-- no tienen checkout_pro_order_id. Mantener esa verificación para las compras
-- en tránsito, sin permitir que este camino toque reservas del esquema nuevo.
create function ventas.confirmar_api_anterior(
  p_id uuid, p_payment text, p_total numeric, p_seller bigint, p_status text
) returns text language plpgsql set search_path = '' as $$
declare
  validos boolean;
  esperado numeric;
begin
  if p_status <> 'approved' then return 'ignored'; end if;
  perform 1 from public."Tickets"
  where checkout_pro_order_id is null and "Estado" = p_id::text for update;
  if not found then return 'unknown_order'; end if;
  select count(distinct t."event-id") = 1
         and count(*) = count(mp.mp_user_id) and count(*) = count(td.precio)
         and bool_and(td.precio > 0),
         sum(td.precio)
  into validos, esperado
  from public."Tickets" t
  join public."Eventos" e on e.id = t."event-id"
  left join public."MercadoPagoCheckoutAPI" mp
    on mp.socioid = e."ID usuario" and mp.mp_user_id = p_seller
  left join (
    select eventid,btrim(nombre) as tipo,min(precio) as precio
    from public.ticketsdate group by 1,2 having count(*)=1
  ) td on td.eventid = t."event-id" and td.tipo = t.tipo
  where t.checkout_pro_order_id is null and t."Estado" = p_id::text;
  if validos is not true or esperado is distinct from p_total then return 'mismatch'; end if;
  update public."Tickets" set "Estado" = 'sí', "payment-id" = p_payment
  where checkout_pro_order_id is null and "Estado" = p_id::text;
  return 'paid';
end;
$$;

-- Sólo recibe el resultado de GET /v1/payments/{id} verificado por el webhook.
-- El bloqueo y la escritura de los QR y del libro forman una sola transacción.
create function ventas.confirmar(
  p_id uuid, p_payment text, p_total numeric, p_seller bigint, p_status text,
  p_metodo text, p_reembolsado numeric
) returns text language plpgsql security definer set search_path = '' as $$
declare
  compra public.checkout_pro_orders%rowtype;
  detalle ventas.ordenes%rowtype;
  evento_id bigint;
  estado text;
  anterior numeric;
  acumulado numeric;
  confirmadas integer;
begin
  if p_id is null or coalesce(p_payment,'') !~ '^[0-9]+$'
     or p_seller is null or p_total is null or p_total <= 0 or p_total >= 'Infinity'::numeric
     or p_metodo is null or p_metodo not in ('pro','api') or p_status is null
     or p_reembolsado is null or p_reembolsado not between 0 and p_total
     or p_reembolsado <> round(p_reembolsado,2) then
    return 'mismatch';
  end if;
  select eventid into evento_id from public.checkout_pro_orders where id = p_id;
  if not found then
    if p_metodo = 'api' then
      return ventas.confirmar_api_anterior(p_id,p_payment,p_total,p_seller,p_status);
    end if;
    return 'unknown_order';
  end if;

  perform pg_advisory_xact_lock(evento_id);
  select * into strict compra from public.checkout_pro_orders where id = p_id for update;
  select * into detalle from ventas.ordenes where orden_id = p_id;
  if not found then
    if p_metodo <> 'pro' then return 'mismatch'; end if;
    if p_status not in ('approved','refunded','charged_back') then return 'pending'; end if;
    return public.checkout_pro_confirm(p_id,p_payment,p_total,p_seller,p_status);
  end if;

  if detalle.metodo <> p_metodo or detalle.mp_user_id <> p_seller or compra.total <> p_total then
    return 'mismatch';
  end if;
  if compra.payment_id is not null and compra.payment_id <> p_payment then return 'different_payment'; end if;
  if compra.status in ('refunded','charged_back') then return 'already_revoked'; end if;
  if p_status in ('pending','in_process','authorized','rejected','cancelled','approved','refunded','charged_back') then
    insert into ventas.intentos_pago as i(orden_id,pago,en_curso)
    values (p_id,p_payment,p_status in ('pending','in_process','authorized'))
    on conflict(orden_id,pago) do update set en_curso=false,actualizado=clock_timestamp()
      where i.en_curso and not excluded.en_curso;
  end if;
  -- Un intento fallido en Pro no cancela la preferencia para otros medios.
  if p_metodo = 'pro' and p_status in ('rejected','cancelled') then return 'ignored'; end if;
  if p_status in ('rejected','cancelled') and compra.paid_at is null then
    update public.checkout_pro_orders set status = p_status, payment_id = p_payment where id = p_id;
    return p_status;
  end if;
  if p_status not in ('approved','refunded','charged_back') then return 'pending'; end if;

  acumulado := case when p_status in ('refunded','charged_back') then p_total else p_reembolsado end;
  estado := case when p_status = 'charged_back' then 'charged_back'
                 when acumulado = p_total then 'refunded' else 'paid' end;

  if compra.paid_at is null and p_status = 'approved' then
    update public."Tickets" set "Estado" = 'sí', "payment-id" = p_payment
    where checkout_pro_order_id = p_id and "Estado" = p_id::text;
    get diagnostics confirmadas = row_count;
    if confirmadas <> detalle.cantidad then raise exception 'Reserva de entradas incompleta'; end if;
    if detalle.asignacion is not null then
      insert into ventas.apuntes(orden_id,reembolsado,tipo,cantidad,importe,comision)
      values(p_id,0,'venta',detalle.cantidad,p_total,detalle.comision);
    end if;
    compra.paid_at := now();
  end if;

  -- Un reverso recibido antes de la primera aprobación invalida la reserva
  -- sin inventar una venta. Una aprobación atrasada no podrá revivirla.
  if estado in ('refunded','charged_back') then
    update public."Tickets" set "Estado" = estado, "payment-id" = p_payment
    where checkout_pro_order_id = p_id;
  end if;
  update public.checkout_pro_orders
    set status = estado, payment_id = p_payment, paid_at = compra.paid_at where id = p_id;

  if detalle.asignacion is not null and compra.paid_at is not null and acumulado > 0 then
    select max(reembolsado) into strict anterior from ventas.apuntes where orden_id = p_id;
    if acumulado > anterior then
      -- MP no identifica el QR devuelto. El parcial mantiene las unidades,
      -- prorratea la comisión y descuenta sólo la diferencia entre acumulados
      -- redondeados. El reverso total cancela todas las unidades y centavos.
      insert into ventas.apuntes(orden_id,reembolsado,tipo,cantidad,importe,comision)
      values (
        p_id, acumulado, case when estado='charged_back' then 'contracargo' else 'devolucion' end,
        case when acumulado = p_total then -detalle.cantidad else 0 end,
        anterior - acumulado,
        round(detalle.comision * anterior / p_total,2) - round(detalle.comision * acumulado / p_total,2)
      );
    end if;
  end if;
  return estado;
end;
$$;

-- API de servidor. Los privilegios elevados viven sólo en el esquema privado.
-- Nunca se acepta un importe del navegador como base de la comisión.
create function public.vendedores_reservar(
  p_id uuid, p_event bigint, p_buyer text, p_items jsonb, p_metodo text, p_token text
) returns jsonb language sql security invoker set search_path = '' as $$
  select ventas.reservar(p_id,p_event,p_buyer,p_items,p_metodo,p_token);
$$;

create function public.vendedores_confirmar(
  p_id uuid, p_payment text, p_total numeric, p_seller bigint, p_status text, p_metodo text, p_reembolsado numeric
) returns text language sql security invoker set search_path = '' as $$
  select ventas.confirmar(p_id,p_payment,p_total,p_seller,p_status,p_metodo,p_reembolsado);
$$;

revoke all on function ventas.reservar, ventas.confirmar, ventas.confirmar_api_anterior,
  public.vendedores_reservar, public.vendedores_confirmar from public, anon, authenticated, service_role;
grant usage on schema ventas to service_role;
grant execute on function ventas.reservar, ventas.confirmar,
  public.vendedores_reservar, public.vendedores_confirmar to service_role;

commit;
