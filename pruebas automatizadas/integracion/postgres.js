const { Client } = require("pg");
const assert = require("node:assert/strict");

// Adaptador mínimo PostgREST para la base local creada con supabase/tests/fixture.sql.
// Las solicitudes se encolan para no cruzar las identidades en una misma transacción.
async function conectar() {
  const host = process.env.PGHOST || "127.0.0.1";
  assert(host.startsWith("/") || ["127.0.0.1", "::1"].includes(host), "Solo se admite PostgreSQL local");
  const db = new Client({ host, database: process.env.PGDATABASE || "browser" });
  await db.connect();
  await db.query("begin");
  let cola = Promise.resolve();

  function consulta(rol, uid, sql, valores = []) {
    const tarea = cola.then(async () => {
      assert(["anon", "authenticated", "service_role"].includes(rol));
      await db.query("set local role " + rol);
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [uid || ""]);
      // Aislar cada solicitud como lo haría PostgREST. Una validación
      // rechazada no debe invalidar la transacción del recorrido completo.
      await db.query("savepoint solicitud");
      try {
        const resultado = await db.query(sql, valores);
        return resultado.rows;
      } catch (error) {
        await db.query("rollback to savepoint solicitud");
        throw error;
      } finally {
        await db.query("release savepoint solicitud");
      }
    });
    cola = tarea.catch(() => {});
    return tarea;
  }

  async function rpc(nombre, datos, usuario, servidor = false) {
    assert.match(nombre, /^(vendedores_[a-z_]+|increment_analytics_counter|tiene_medio_de_cobro|scanner_validate)$/);
    const parametros = Object.keys(datos).map((clave, i) => {
      assert.match(clave, /^p_[a-z_]+$/);
      return clave + " => $" + (i + 1);
    });
    const valores = Object.values(datos).map(d => Array.isArray(d) ? JSON.stringify(d) : d);
    const rol = servidor ? "service_role" : usuario ? "authenticated" : "anon";
    const [fila] = await consulta(rol, usuario?.id,
      "select public." + nombre + "(" + parametros.join(", ") + ") as resultado", valores);
    return fila.resultado;
  }

  async function api({ pathname, datos, searchParams, usuario, metodo, individual }) {
    const igual = campo => searchParams.get(campo)?.replace(/^eq\./, "");
    if (pathname.startsWith("/rest/v1/rpc/")) return rpc(pathname.split("/").pop(), datos, usuario);
    if (pathname === "/rest/v1/Eventos") {
      const pedido = igual("id");
      if (metodo === "PATCH") {
        assert.deepEqual(Object.keys(datos), ["ubicacion"]);
        assert.equal(igual("ID usuario"), usuario.id);
        const filas = await consulta("authenticated", usuario.id,
          'update public."Eventos" set ubicacion=$1 where id=$2 and "ID usuario"=$3 returning id',
          [datos.ubicacion, pedido, usuario.id]);
        return individual ? filas[0] : filas;
      }
      assert.equal(metodo, "GET");
      if (!pedido) assert.equal(igual("ID usuario"), usuario.id);
      const filas = await consulta(usuario ? "authenticated" : "anon", usuario?.id,
        'select * from public."Eventos" where ' + (pedido ? 'id = $1' : '"ID usuario" = $1'),
        [pedido || usuario.id]);
      return filas.map(f => ({ ...f, imagen: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>" }));
    }
    if (pathname === "/rest/v1/ticketsdate") {
      if (metodo === "PATCH") {
        const filas = await consulta("authenticated", usuario.id,
          "update public.ticketsdate set precio=$1,nombre=$2,limite=$3,orden=$4 where id=$5 and eventid=$6 returning id",
          [datos.precio, datos.nombre, datos.limite, datos.orden, igual("id"), igual("eventid")]);
        return individual ? filas[0] : filas;
      }
      assert.equal(metodo, "GET");
      const filtro = searchParams.get("eventid");
      assert.match(filtro, /^(eq\.\d+|in\.\(\d+(,\d+)*\))$/);
      const ids = filtro.match(/\d+/g);
      return consulta(usuario ? "authenticated" : "anon", usuario?.id,
        "select * from public.ticketsdate where eventid = any($1::bigint[]) order by id", [ids]);
    }
    if (pathname === "/rest/v1/sociostyle") {
      return [{ eventid: igual("eventid"), planilla: "moderna", tipografia: "Arial", "color de fondo": "#fff" }];
    }
    throw new Error("Consulta inesperada");
  }

  async function cerrar() {
    await cola;
    try { await db.query("rollback"); } finally { await db.end(); }
  }
  return { api, rpc, cerrar, servicio: (sql, valores) => consulta("service_role", null, sql, valores) };
}
module.exports = { conectar };
