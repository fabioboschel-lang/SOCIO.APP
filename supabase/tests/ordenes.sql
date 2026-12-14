-- Sólo en la base local de fixture.sql, tras aplicar las migraciones.
-- Cada assert aborta si se rompe una condición. No se dejan datos de prueba.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  dueno constant text := '10000000-0000-4000-8000-000000000001';
  cuenta constant text := '20000000-0000-4000-8000-000000000001';
  items constant jsonb := '[{"tipo":"General","cantidad":3}]';
  vendedor uuid;
  codigo text;
  enlace text;
  metodo text;
  orden uuid;
  pago text;
  clave uuid;
  reserva jsonb;
  etiqueta text;
  qr uuid;
  fallido boolean;
  neto numeric;
  unidades integer;
  residual numeric;
begin
  foreach etiqueta in array array['anon','authenticated'] loop
    assert not has_function_privilege(etiqueta,'public.vendedores_reservar(uuid,bigint,text,jsonb,text,text)','execute');
    assert not has_function_privilege(etiqueta,'public.vendedores_confirmar(uuid,text,numeric,bigint,text,text,numeric)','execute');
    assert not has_function_privilege(etiqueta,'ventas.confirmar(uuid,text,numeric,bigint,text,text,numeric)','execute');
    assert not has_table_privilege(etiqueta,'ventas.ordenes','select');
    assert not has_table_privilege(etiqueta,'ventas.apuntes','insert');
    assert not has_table_privilege(etiqueta,'ventas.movimientos','select');
  end loop;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub',dueno,true);
  vendedor := public.vendedores_guardar(null,'Prueba pagos','porcentaje',10,gen_random_uuid());
  perform public.vendedores_asignar(1,jsonb_build_array(jsonb_build_object('id',vendedor,'modo','heredar')));
  codigo := public.vendedores_invitar(vendedor)->>'codigo';
  perform set_config('request.jwt.claim.sub',cuenta,true);
  assert public.vendedores_vincular(codigo,true)->>'ok' = 'true';
  reset role;
  select token into strict enlace from ventas.asignaciones where ventas.asignaciones.perfil = vendedor and evento=1;
  assert enlace is not null;

  foreach metodo in array array['pro','api'] loop
    orden := gen_random_uuid();
    pago := case metodo when 'pro' then '6101' else '6102' end;
    set local role service_role;
    reserva := public.vendedores_reservar(orden,1,'comprador',items,metodo,enlace);
    assert reserva @> '{"existing":false,"cantidad":3,"total":30000,"fee":3000,"mp_user_id":"101"}';
    assert public.vendedores_confirmar(orden,pago,30000,101,'pending',metodo,0) = 'pending';
    assert public.vendedores_confirmar(orden,pago,30000,102,'approved',metodo,0) = 'mismatch';
    assert public.vendedores_confirmar(orden,pago,29999,101,'approved',metodo,0) = 'mismatch';
    assert public.vendedores_confirmar(orden,pago,30000,101,'approved',metodo,30001) = 'mismatch';
    reset role;
    assert not exists(select from ventas.apuntes where orden_id=orden);
    assert (select count(*) from public."Tickets" where checkout_pro_order_id=orden and "Estado"=orden::text) = 3;

    -- Se congelan el precio, la comisión y el vínculo. El reintento no puede
    -- cambiar la selección, el comprador, el método ni la atribución.
    perform set_config('request.jwt.claim.sub',dueno,true);
    set local role authenticated;
    perform public.vendedores_guardar(vendedor,'Prueba pagos','fija',1.25,gen_random_uuid());
    perform public.vendedores_estado(vendedor,'suspender');
    update public.ticketsdate set precio=9000 where eventid=1;
    reset role;
    set local role service_role;
    reserva := public.vendedores_reservar(orden,1,'comprador',
      '[{"tipo":"General","cantidad":2},{"tipo":"General","cantidad":1}]',metodo,null);
    assert reserva @> '{"existing":true,"cantidad":3,"total":30000,"fee":3000}';
    foreach etiqueta in array array['comprador','metodo','unidades'] loop
      fallido := false;
      begin
        perform public.vendedores_reservar(orden,1,case when etiqueta='comprador' then 'otro' else 'comprador' end,
          case when etiqueta='unidades' then '[{"tipo":"General","cantidad":2}]'::jsonb else items end,
          case when etiqueta='metodo' then case metodo when 'pro' then 'api' else 'pro' end else metodo end,enlace);
      exception when raise_exception then fallido := true;
      end;
      assert fallido, 'Pudo cambiar el pedido al reintentar';
    end loop;

    -- Una compra nueva durante la suspensión queda como directa.
    clave := gen_random_uuid();
    perform public.vendedores_reservar(clave,1,'comprador',items,metodo,enlace);
    assert public.vendedores_confirmar(clave,pago||'0',27000,101,'approved',metodo,0) = 'paid';
    reset role;
    assert (select asignacion is null from ventas.ordenes where orden_id=clave);
    assert not exists(select from ventas.apuntes where orden_id=clave);
    assert (select count(*) from public."Tickets" where checkout_pro_order_id=clave and "Estado"='sí') = 3;

    set local role service_role;
    assert public.vendedores_confirmar(orden,pago,30000,101,'approved',metodo,0) = 'paid';
    assert public.vendedores_confirmar(orden,pago,30000,101,'approved',metodo,0) = 'paid';
    assert public.vendedores_confirmar(orden,pago||'9',30000,101,'approved',metodo,0) = 'different_payment';
    select qr_token into qr from public."Tickets" where checkout_pro_order_id=orden and "Estado"='sí' limit 1;
    assert public.scanner_validate(1,'55555555-5555-4555-8555-555555555555',qr)->>'status' = 'valid';
    assert public.scanner_validate(1,'55555555-5555-4555-8555-555555555555',qr)->>'status' = 'used';
    reset role;
    assert (select count(*) from public."Tickets" where checkout_pro_order_id=orden) = 3;
    assert (select count(*) from ventas.apuntes where orden_id=orden) = 1;
    assert exists(select from ventas.apuntes where orden_id=orden and tipo='venta' and importe=30000 and comision=3000 and cantidad=3);

    -- Dos devoluciones parciales, la primera repetida y luego desordenada.
    set local role service_role;
    perform public.vendedores_confirmar(orden,pago,30000,101,'approved',metodo,1000.05);
    perform public.vendedores_confirmar(orden,pago,30000,101,'approved',metodo,1000.05);
    perform public.vendedores_confirmar(orden,pago,30000,101,'approved',metodo,2000.10);
    perform public.vendedores_confirmar(orden,pago,30000,101,'approved',metodo,1000.05);
    reset role;
    assert (select count(*) from ventas.apuntes where orden_id=orden) = 3;
    select sum(importe),sum(comision),sum(cantidad) into neto,residual,unidades
      from ventas.apuntes where orden_id=orden;
    assert neto=27999.90 and residual=2799.99 and unidades=3;

    etiqueta := case metodo when 'pro' then 'refunded' else 'charged_back' end;
    set local role service_role;
    assert public.vendedores_confirmar(orden,pago,30000,101,etiqueta,metodo,0) = etiqueta;
    assert public.vendedores_confirmar(orden,pago,30000,101,'approved',metodo,0) = 'already_revoked';
    assert public.scanner_validate(1,'55555555-5555-4555-8555-555555555555',qr)->>'status' = 'unpaid';
    reset role;
    select sum(importe),sum(comision),sum(cantidad) into neto,residual,unidades
      from ventas.apuntes where orden_id=orden;
    assert neto=0 and residual=0 and unidades=0;
    assert (select count(*) from ventas.apuntes where orden_id=orden) = 4;

    -- Importe fijo por unidad y ausencia explícita de comisión.
    perform public.vendedores_estado(vendedor,'reactivar');
    orden := gen_random_uuid();
    perform public.vendedores_reservar(orden,1,'comprador',items,metodo,enlace);
    perform public.vendedores_confirmar(orden,pago||'1',27000,101,'approved',metodo,0);
    assert (select comision from ventas.apuntes where orden_id=orden) = 3.75;
    perform public.vendedores_asignar(1,jsonb_build_array(jsonb_build_object('id',vendedor,'modo','ninguna')));
    orden := gen_random_uuid();
    perform public.vendedores_reservar(orden,1,'comprador',items,metodo,enlace);
    perform public.vendedores_confirmar(orden,pago||'2',27000,101,'approved',metodo,0);
    assert exists(select from ventas.apuntes where orden_id=orden and comision is null);
    perform public.vendedores_asignar(1,jsonb_build_array(jsonb_build_object('id',vendedor,'modo','heredar')));
    perform public.vendedores_guardar(vendedor,'Prueba pagos','porcentaje',10,gen_random_uuid());
    update public.ticketsdate set precio=10000 where eventid=1;
  end loop;

  -- Prueba de límites compartidos por ambos checkouts. La plaza escaneada
  -- se mantiene ocupada y la reserva en curso impide sobreventa.
  update public.ticketsdate set limite=3 where eventid=2;
  orden := gen_random_uuid();
  perform public.vendedores_reservar(orden,2,'directa',items,'api',enlace);
  assert (select asignacion is null from ventas.ordenes where orden_id=orden);
  assert (select cantidad from ventas.ocupacion where evento=2)=3;
  fallido := false;
  begin
    perform public.vendedores_reservar(gen_random_uuid(),2,'directa',items,'pro',null);
  exception when raise_exception then fallido := true;
  end;
  assert fallido;
  assert public.vendedores_confirmar(orden,'6103',30000,101,'rejected','api',0)='rejected';
  assert not exists(select from ventas.ocupacion where evento=2);
  orden := gen_random_uuid();
  perform public.vendedores_reservar(orden,2,'directa',items,'pro',null);
  assert public.vendedores_confirmar(orden,'6104',30000,101,'cancelled','pro',0)='ignored';
  assert public.vendedores_confirmar(orden,'6105',30000,101,'approved','pro',0)='paid';
  select qr_token into qr from public."Tickets" where checkout_pro_order_id=orden limit 1;
  update public."Tickets" set used_at=now() where qr_token=qr;
  assert (select cantidad from ventas.ocupacion where evento=2)=3;

  -- Compras iniciadas con las funciones anteriores a la migración.
  orden := gen_random_uuid();
  perform public.checkout_pro_reserve(orden,1,'anterior',items);
  assert public.vendedores_confirmar(orden,'6106',30000,101,'approved','pro',0)='paid';
  orden := gen_random_uuid();
  insert into public."Tickets" ("event-id","User","Estado",tipo) values(1,'anterior',orden::text,'General');
  assert public.vendedores_confirmar(orden,'6107',10000,102,'approved','api',0)='mismatch';
  assert public.vendedores_confirmar(orden,'6107',10000,101,'approved','api',0)='paid';
  assert public.vendedores_confirmar(orden,'6107',10000,101,'approved','api',0)='unknown_order';
  assert (select count(*) from public."Tickets" where "payment-id"='6107' and "Estado"='sí')=1;
end;
$$;
rollback;

-- Una reserva abandonada caduca a los 30 minutos. Si el proveedor ya tiene
-- un pago en curso, el cupo sigue ocupado aunque la preferencia haya vencido.
begin;
set local plpgsql.check_asserts = on;
do $$
declare
  metodo text;
  orden uuid;
  pago text;
  items constant jsonb := '[{"tipo":"General","cantidad":1}]';
begin
  update public."Eventos" set capacidad=1 where id=2;
  foreach metodo in array array['api','pro'] loop
    orden:=gen_random_uuid();
    pago:=case metodo when 'api' then '7771' else '7772' end;
    perform public.vendedores_reservar(orden,2,'persona',items,metodo,null);
    update public.checkout_pro_orders set status='pending',expires_at=now()-interval '1 min' where id=orden;
    assert not exists(select from ventas.ocupacion where evento=2);
    assert public.vendedores_confirmar(orden,pago,10000,101,'in_process',metodo,0)='pending';
    assert (select cantidad from ventas.ocupacion where evento=2)=1;
    assert public.vendedores_reservar(orden,2,'persona',items,metodo,null)->>'status'='processing';
    begin
      perform public.vendedores_reservar(gen_random_uuid(),2,'otra persona',items,'pro',null);
      assert false, 'Se reservó una entrada en proceso de pago.';
    exception when raise_exception then
      assert sqlerrm='Capacidad insuficiente';
    end;
    perform public.vendedores_confirmar(orden,pago,10000,101,'cancelled',metodo,0);
    perform public.vendedores_confirmar(orden,pago,10000,101,'pending',metodo,0);
    assert not exists(select from ventas.ocupacion where evento=2);
  end loop;
end $$;
rollback;
