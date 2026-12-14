-- Ejecutar con el rol local administrador sobre la base de fixture.sql.
-- Las identidades de PostgREST se simulan por transacción, nunca por datos del navegador.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  rol text;
  objeto record;
  ana uuid;
  beto uuid;
  otro uuid;
  nuevo bigint;
  clave uuid := gen_random_uuid();
  periodo uuid;
  orden uuid := gen_random_uuid();
  pago uuid;
  codigo text;
  invalido text;
  enlace text;
  resultado jsonb;
  i integer;
  dueno constant text := '10000000-0000-4000-8000-000000000001';
  ajeno constant text := '10000000-0000-4000-8000-000000000002';
  vendedor constant text := '20000000-0000-4000-8000-000000000001';
  nueva_cuenta constant text := '20000000-0000-4000-8000-000000000002';
begin
  for objeto in select oid,relkind,relrowsecurity from pg_class where relnamespace='ventas'::regnamespace and relkind in ('r','v') loop
    assert objeto.relkind='v' or objeto.relrowsecurity;
    foreach rol in array array['anon','authenticated'] loop
      assert not has_table_privilege(rol,objeto.oid,'select,insert,update,delete,truncate');
    end loop;
  end loop;
  for objeto in select oid,proname,prosecdef from pg_proc where pronamespace='public'::regnamespace and proname like 'vendedores_%' loop
    assert not objeto.prosecdef;
    assert has_function_privilege('anon',objeto.oid,'execute')=(objeto.proname in ('vendedores_resolver','vendedores_evento'));
    assert has_function_privilege('authenticated',objeto.oid,'execute')=(objeto.proname not in ('vendedores_reservar','vendedores_confirmar'));
    assert has_function_privilege('service_role',objeto.oid,'execute')=(objeto.proname in ('vendedores_reservar','vendedores_confirmar'));
  end loop;
  assert not has_function_privilege('authenticated','ventas.resumen(boolean)','execute');
  assert not has_function_privilege('authenticated','ventas.snapshot(bigint,text)','execute');
  assert not has_function_privilege('authenticated','public.scanner_validate(bigint,uuid,uuid)','execute');
  assert not has_table_privilege('authenticated','public."MercadoPago"','select');
  assert not has_table_privilege('authenticated','public."MercadoPagoCheckoutAPI"','select');
  assert not has_table_privilege('authenticated','public.checkout_pro_orders','select');
  assert not has_table_privilege('authenticated','public.analytics_counters','select');
  set local role anon;
  assert exists(select from public.ticketsdate where eventid=1);
  assert not public.vendedores_resolver(1,repeat('a',48));
  begin perform public.vendedores_panel(); assert false; exception when insufficient_privilege then null; end;
  begin perform public.vendedores_vincular('invalido',true); assert false; exception when insufficient_privilege then null; end;
  assert public.increment_analytics_counter('session','v1','session_view')=1;
  begin perform public.increment_analytics_counter('vendedores','v1','view'); assert false; exception when raise_exception then null; end;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub',dueno,true);
  assert public.increment_analytics_counter('vendedores','v1','view')=1;
  assert public.increment_analytics_counter('navigation','v2','vendedores_click')=1;
  begin perform public.increment_analytics_counter('vendedores','v1','pago'); assert false; exception when raise_exception then null; end;
  begin perform public.increment_analytics_counter('vendedores','v1','view',2); assert false; exception when raise_exception then null; end;

  -- Alta/edición con el trigger de sociostyle que ya usa el editor.
  insert into public."Eventos"("ID usuario",nombre,fecha) values(auth.uid(),'Evento nuevo',now()+interval '1 day') returning id into nuevo;
  assert exists(select from public.sociostyle where eventid=nuevo and socioid=auth.uid());
  assert public.guardar_portada_evento(nuevo,'https://ejemplo.invalid/portada');
  update public.sociostyle set tipografia='Arial' where eventid=nuevo;
  assert found;
  insert into public.ticketsdate(eventid,nombre,precio) values(nuevo,'VIP',2500);
  update public.ticketsdate set precio=2550 where eventid=nuevo;
  assert found;
  delete from public.ticketsdate where eventid=nuevo;
  assert found;
  begin
    update public."Eventos" set "ID usuario"=ajeno::uuid where id=nuevo;
    assert false;
  exception when insufficient_privilege then null; end;

  perform public.vendedores_organizador('Club uno');
  ana:=public.vendedores_guardar(null,'  Ana  ','porcentaje',10,clave);
  assert ana=public.vendedores_guardar(null,'Ana','porcentaje',10,clave);
  begin perform public.vendedores_guardar(null,'Otra','porcentaje',10,clave); assert false; exception when raise_exception then null; end;
  beto:=public.vendedores_guardar(null,'Ana','ninguna',null,gen_random_uuid());
  assert ana<>beto;
  begin perform public.vendedores_guardar(null,' ','ninguna',null,clave); assert false; exception when raise_exception then null; end;
  begin perform public.vendedores_guardar(ana,'Ana','porcentaje',100.01,clave); assert false; exception when raise_exception then null; end;
  begin perform public.vendedores_guardar(ana,'Ana','fija',-1,clave); assert false; exception when raise_exception then null; end;
  begin perform public.vendedores_guardar(ana,'Ana','fija',1.001,clave); assert false; exception when raise_exception then null; end;
  perform public.vendedores_asignar(1,jsonb_build_array(jsonb_build_object('id',ana,'modo','heredar')));
  perform public.vendedores_asignar(2,jsonb_build_array(jsonb_build_object('id',ana,'modo','fija','excepcion','1000')));
  begin perform public.vendedores_asignar(3,'[]'); assert false; exception when raise_exception then null; end;
  begin perform public.vendedores_guardar(ana,'Ana','fija',10001,clave); assert false; exception when raise_exception then null; end;
  begin update public.ticketsdate set precio=999 where eventid=2; assert false; exception when raise_exception then null; end;
  begin
    perform public.vendedores_asignar(1,jsonb_build_array(jsonb_build_object('id',ana,'modo','fija','excepcion',10001)));
    assert false;
  exception when raise_exception then null; end;
  assert jsonb_array_length(public.vendedores_panel()->'perfiles')=2;
  reset role;
  assert not exists(select from ventas.asignaciones where perfil=ana and token is not null);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',ajeno,true);
  assert public.vendedores_panel()->'perfiles'='[]'::jsonb;
  assert not public.guardar_portada_evento(1,'sin permiso');
  update public."Eventos" set nombre='sin permiso' where id=1;
  assert not found;
  update public.ticketsdate set precio=1 where eventid=1;
  assert not found;
  begin perform public.vendedores_guardar(ana,'Sin permiso','ninguna',null,clave); assert false; exception when raise_exception then null; end;
  begin perform public.vendedores_invitar(ana); assert false; exception when raise_exception then null; end;
  begin perform public.vendedores_estado(ana,'desvincular'); assert false; exception when raise_exception then null; end;
  begin perform public.vendedores_asignar(1,'[]'); assert false; exception when raise_exception then null; end;
  otro:=public.vendedores_guardar(null,'Otro','ninguna',null,clave);
  begin
    perform public.vendedores_asignar(3,jsonb_build_array(jsonb_build_object('id',otro,'modo','heredar'),jsonb_build_object('id',ana,'modo','heredar')));
    assert false;
  exception when raise_exception then null; end;
  assert public.vendedores_panel()#>'{perfiles,0,eventos}'='[]'::jsonb;
  perform set_config('request.jwt.claim.sub',dueno,true);

  -- Expiración, revocación, rotación, previsualización, un solo uso y límites.
  invalido:=public.vendedores_invitar(ana)->>'codigo';
  reset role;
  update ventas.invitaciones set vence=now()-interval '1 second' where perfil=ana;
  set local role authenticated;
  assert public.vendedores_vincular(invalido,true)->>'error'='invalido';
  invalido:=public.vendedores_invitar(ana)->>'codigo';
  perform public.vendedores_estado(ana,'revocar');
  assert public.vendedores_vincular(invalido,true)->>'error'='invalido';
  invalido:=public.vendedores_invitar(ana)->>'codigo';
  codigo:=public.vendedores_invitar(ana)->>'codigo';
  assert public.vendedores_vincular(invalido,true)->>'error'='invalido';
  assert length(codigo)=32;
  perform set_config('request.jwt.claim.sub',vendedor,true);
  assert public.vendedores_vincular(upper(codigo),false)='{"ok":true,"nombre":"Ana","organizador":"Club uno"}'::jsonb;
  assert public.vendedores_portal()->'perfiles'='[]'::jsonb;
  assert public.vendedores_vincular(codigo,true)->>'ok'='true';
  assert public.vendedores_vincular(codigo,true)->>'error'='invalido';
  assert public.vendedores_panel()->'perfiles'='[]'::jsonb;
  begin perform public.vendedores_guardar(ana,'Ana','porcentaje',99,clave); assert false; exception when raise_exception then null; end;
  begin perform 1 from ventas.invitaciones; assert false; exception when insufficient_privilege then null; end;
  begin perform 1 from ventas.liquidaciones; assert false; exception when insufficient_privilege then null; end;
  resultado:=public.vendedores_portal();
  assert jsonb_array_length(resultado->'perfiles')=1;
  assert jsonb_array_length(resultado#>'{perfiles,0,eventos}')=2;
  periodo:=(resultado#>>'{perfiles,0,periodos,0,id}')::uuid;
  enlace:=resultado#>>'{perfiles,0,eventos,0,token}';
  assert enlace ~ '^[A-Za-z0-9]{7}$';
  assert public.vendedores_evento(enlace)='1';
  set local role anon;
  assert public.vendedores_resolver(1,enlace);
  assert not public.vendedores_resolver(2,enlace);
  assert not public.vendedores_resolver(1,codigo);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',dueno,true);
  codigo:=public.vendedores_invitar(beto)->>'codigo';
  perform set_config('request.jwt.claim.sub',vendedor,true);
  assert public.vendedores_vincular(codigo,true)->>'error'='duplicado';
  perform set_config('request.jwt.claim.sub',ajeno,true);
  codigo:=public.vendedores_invitar(otro)->>'codigo';
  perform set_config('request.jwt.claim.sub',vendedor,true);
  assert public.vendedores_vincular(codigo,true)->>'ok'='true';
  assert jsonb_array_length(public.vendedores_portal()->'perfiles')=2;
  perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000006',true);
  for i in 1..10 loop
    assert public.vendedores_vincular('invalido',false)->>'error'='invalido';
  end loop;
  assert public.vendedores_vincular(codigo,true)->>'error'='limite';

  -- Quitar el vendedor entre la reserva y el webhook no modifica la orden.
  set local role service_role;
  perform public.vendedores_reservar(orden,1,'comprador','[{"tipo":"General","cantidad":3}]','api',enlace);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',dueno,true);
  perform public.vendedores_asignar(1,'[]');
  assert not public.vendedores_resolver(1,enlace);
  set local role service_role;
  assert public.vendedores_confirmar(orden,'920001',30000,101,'approved','api',0)='paid';
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',vendedor,true);
  assert not exists(select from public."Tickets");
  begin perform public.vendedores_pago(ana,periodo,1,current_date,null,clave,null); assert false; exception when raise_exception then null; end;
  perform set_config('request.jwt.claim.sub',dueno,true);
  perform public.vendedores_asignar(1,jsonb_build_array(jsonb_build_object('id',ana,'modo','heredar')));
  assert not public.vendedores_resolver(1,enlace);
  assert public.vendedores_inicio() @> '[{"id":1,"asignados":1,"entradas":3,"importe":30000,"ventas":1}]';
  clave:=gen_random_uuid();
  pago:=public.vendedores_pago(ana,periodo,3000,current_date,'Privada',clave,null);
  assert pago=public.vendedores_pago(ana,periodo,3000,current_date,'Privada',clave,null);
  begin perform public.vendedores_pago(ana,periodo,1,current_date,null,gen_random_uuid(),null); assert false; exception when raise_exception then null; end;
  perform set_config('request.jwt.claim.sub',vendedor,true);
  resultado:=public.vendedores_portal();
  assert resultado @> '{"perfiles":[{"periodos":[{"generada":3000,"pagada":3000}],"eventos":[{"id":1,"entradas":3,"ventas":1}]}]}';
  assert resultado::text not like '%Privada%' and resultado::text not like '%comprador%';
  select evento->>'token' into strict enlace from jsonb_array_elements(resultado->'perfiles') f,
    jsonb_array_elements(f->'eventos') evento where evento->>'id'='1';
  assert public.vendedores_resolver(1,enlace);
  perform set_config('request.jwt.claim.sub',dueno,true);
  perform public.vendedores_estado(ana,'desvincular');
  assert not public.vendedores_resolver(1,enlace);
  codigo:=public.vendedores_invitar(ana)->>'codigo';
  perform set_config('request.jwt.claim.sub',vendedor,true);
  assert jsonb_array_length(public.vendedores_portal()->'perfiles')=1;
  assert not (public.vendedores_portal() @> '{"perfiles":[{"organizador":"Club uno"}]}');
  perform set_config('request.jwt.claim.sub',nueva_cuenta,true);
  assert public.vendedores_vincular(codigo,true)->>'ok'='true';
  resultado:=public.vendedores_portal();
  assert resultado @> '{"perfiles":[{"movimientos":[],"pagos":[],"periodos":[{"generada":0,"pagada":0}],"eventos":[{"id":1,"entradas":0}]}]}';
  assert resultado#>'{perfiles,0,movimientos}'='[]'::jsonb and resultado#>'{perfiles,0,pagos}'='[]'::jsonb;
  assert not public.vendedores_resolver(1,enlace);
  perform set_config('request.jwt.claim.sub',dueno,true);
  assert public.vendedores_panel() @> '{"perfiles":[{"periodos":[{"generada":3000,"pagada":3000}]}]}';
  perform public.vendedores_pago(ana,periodo,null,current_date,'Corrección',gen_random_uuid(),pago);
  begin perform public.vendedores_pago(ana,periodo,null,current_date,null,gen_random_uuid(),pago); assert false; exception when raise_exception then null; end;
  assert public.vendedores_panel() @> '{"perfiles":[{"periodos":[{"generada":3000,"pagada":0}]}]}';
  reset role;
  assert (select count(*) from ventas.asignaciones where perfil=ana)=2;
  assert (select count(*) from ventas.liquidaciones where perfil=ana)=2;
end $$;
rollback;
