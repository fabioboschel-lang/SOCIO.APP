// PostgreSQL local exclusivamente. Requiere npm ci en "pruebas automatizadas".
const { createRequire } = require("node:module");
const { readFileSync, readdirSync } = require("node:fs");
const { resolve } = require("node:path");
const { randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");
const { Client } = createRequire(resolve(__dirname, "../../pruebas automatizadas/package.json"))("pg");

const { PGHOST: host, PGDATABASE: database } = process.env;
assert(host && (host.startsWith("/") || ["127.0.0.1","::1"].includes(host)), "Definí PGHOST local.");
assert(database && !["postgres","template0","template1"].includes(database), "Usá una base desechable y vacía.");
const conexiones = [];
async function conectar(rol, usuario) {
  const c = new Client({host,database});
  await c.connect();
  conexiones.push(c);
  if (rol) {
    assert(["authenticated","service_role"].includes(rol));
    await c.query("set role " + rol);
    if (usuario) await c.query("select set_config('request.jwt.claim.sub',$1,false)",[usuario]);
  }
  return async function consultar(sql, valores = []) {
    return (await c.query(sql,valores)).rows?.[0]?.resultado;
  };
}

// Un primer cliente conserva los bloqueos. Se envía la operación de otro
// cliente antes del commit. Cada resultado corresponde a una transacción real.
async function competir(a, b, operacion) {
  await a("begin");
  const primero = await operacion(a);
  const segundo = operacion(b);
  await a("select pg_sleep(0.04)");
  await a("commit");
  return [primero, await segundo];
}

async function concurrencia(admin) {
  const dueno = randomUUID(), persona = randomUUID(), otra = randomUUID();
  await admin("insert into auth.users values ($1),($2),($3)", [dueno,persona,otra]);
  const propietario = await conectar("authenticated",dueno);
  const mismo = await conectar("authenticated",dueno);
  const primera = await conectar("authenticated",persona);
  const segunda = await conectar("authenticated",otra);
  const a = await conectar("service_role"), b = await conectar("service_role");
  const evento = await propietario(`insert into public."Eventos"("ID usuario",nombre,fecha,capacidad)
    values (auth.uid(),'Concurrencia',now()+interval '7 days',6) returning id as resultado`);
  await propietario("insert into public.ticketsdate(eventid,nombre,precio) values ($1,'General',10000)", [evento]);
  for (const tabla of ['"MercadoPago"','"MercadoPagoCheckoutAPI"']) {
    await admin("insert into public."+tabla+" values ($1,222,'local')", [dueno]);
  }
  const clave = randomUUID();
  const alta = c => c("select public.vendedores_guardar(null,'Ana','porcentaje',10,$1) resultado",[clave]);
  const [id,repetido] = await competir(propietario,mismo,alta);
  assert.equal(id,repetido);
  const asignar = c => c("select public.vendedores_asignar($1,$2) resultado",
    [evento, JSON.stringify([{ id, modo:"heredar" }])]);
  await competir(propietario,mismo,asignar);
  const codigo = await propietario("select public.vendedores_invitar($1)->>'codigo' resultado",[id]);
  const canjear = c => c("select public.vendedores_vincular($1,true) resultado",[codigo]);
  const canjes = await competir(primera,segunda,canjear);
  assert.deepEqual(canjes.map(r => r.ok), [true,false]);
  const portal = c => c("select public.vendedores_portal()->'perfiles' resultado");
  const [perfil] = await portal(primera);
  assert.equal(perfil.eventos.length,1);
  assert.deepEqual(await portal(segunda),[]);
  console.log("OK · Alta, asignación y canje en competencia");
  for (const metodo of ["pro","api"]) {
    const orden = randomUUID();
    const pago = (BigInt("0x" + orden.replaceAll("-","")) % 100000000000000n + 100000n).toString();
    const reservar = c => c(`select public.vendedores_reservar($1,$2,'comprador',
      '[{"tipo":"General","cantidad":3}]',$3,$4) resultado`,[orden,evento,metodo,perfil.eventos[0].token]);
    const resultados = await competir(a,b,reservar);
    assert.deepEqual(resultados.map(r => r.existing),[false,true]);
    const confirmar = (c, importe=0) => c(
      "select public.vendedores_confirmar($1,$2,30000,222,'approved',$3,$4) resultado",
      [orden,pago,metodo,importe]);
    assert.deepEqual(await competir(a,b,confirmar),["paid","paid"]);
    assert.equal(await admin('select count(*)::int resultado from public."Tickets" where checkout_pro_order_id=$1',[orden]),3);
    await competir(a,b,c=>confirmar(c,500));
    const apuntes = await admin(`select jsonb_build_array(count(*),sum(cantidad),sum(importe),sum(comision)) resultado
      from ventas.apuntes where orden_id=$1`,[orden]);
    assert.deepEqual(apuntes,[2,3,29500,2950]);
    console.log("OK · Reserva, aprobación y reembolso parcial simultáneos en " + metodo);
  }
  const key = randomUUID();
  const registrar = c => c("select public.vendedores_pago($1,$2,5900,current_date,'local',$3,null) resultado",
     [id,perfil.periodos[0].id,key]);
  const pagos = await competir(propietario,mismo,registrar);
  assert.equal(pagos[0], pagos[1]);
  const [resultado] = await portal(primera);
  assert.equal(resultado.pagos.length,1);
  assert.equal(resultado.periodos[0].pagada,5900);
  assert.equal(resultado.periodos[0].generada,5900);
  assert.equal(resultado.eventos[0].entradas,6);
  assert.equal(resultado.eventos[0].estado,"Sin entradas");
  console.log("OK · Pago externo concurrente, conciliación y capacidad");
}

async function ejecutar() {
  const admin = await conectar();
  const archivo = async ruta => {
    await admin(readFileSync(resolve(__dirname,ruta),"utf8"));
    console.log("OK · " + ruta);
  };
  console.log(await admin("select version() resultado"));
  if (process.argv.includes("--instalar")) {
    await archivo("fixture.sql");
    for (const ruta of readdirSync(resolve(__dirname,"../migrations")).filter(r=>r.endsWith(".sql")).sort()) {
      await archivo("../migrations/" + ruta);
    }
  }
  assert.equal(await admin("select to_regclass('scanner_private.event_keys') is not null and exists(select from auth.users where id='10000000-0000-4000-8000-000000000001') resultado"),true,
    "Falta fixture.sql en la base de prueba");
  await archivo("permisos.sql");
  await archivo("ordenes.sql");
  if (process.argv.includes("--concurrencia")) await concurrencia(admin);
}
ejecutar().catch(error => {
  console.error(error.message, error.where || error.stack);
  process.exitCode=1;
}).finally(()=>Promise.all(conexiones.map(c=>c.end())));
