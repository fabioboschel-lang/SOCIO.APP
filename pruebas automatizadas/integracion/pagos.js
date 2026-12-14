const { registerHooks } = require("node:module");
const { createHmac, randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");

const entorno = {
  SUPABASE_URL: "https://base.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "servicio-de-prueba",
  BUYERS_SUPABASE_URL: "https://comprador.invalid",
  BUYERS_SUPABASE_PUBLISHABLE_KEY: "publica-de-prueba",
  MP_VENTAS_URL: "https://ventas.passflow.space/",
  MP_LIVE_MODE: "false",
  MP_CHECKOUT_PRO_CLIENT_ID: "10",
  MP_CHECKOUT_PRO_CLIENT_SECRET: "cliente-pro-local",
  MP_CHECKOUT_PRO_WEBHOOK_SECRET: "webhook-pro-local",
  MP_CHECKOUT_API_CLIENT_ID: "20",
  MP_CHECKOUT_API_CLIENT_SECRET: "cliente-api-local",
  MP_CHECKOUT_API_WEBHOOK_SECRET: "webhook-api-local"
};

// Node carga los mismos handlers TypeScript que invoca Deno. Resolver el
// especificador npm: con la copia anclada. Nunca consultar el entorno real.
function cargar() {
  const sdk = require.resolve("@supabase/supabase-js");
  const registro = registerHooks({
    resolve(nombre, contexto, siguiente) {
      return siguiente(nombre === "npm:@supabase/supabase-js@2.120.0" ? sdk : nombre, contexto);
    }
  });
  try {
    const { checkout } = require("../../supabase/functions/_shared/checkout.ts");
    const { webhook } = require("../../supabase/functions/_shared/webhook.ts");
    return { checkout, webhook };
  } finally {
    registro.deregister();
  }
}

function pagos(db) {
  const originales = { fetch: globalThis.fetch, Deno: globalThis.Deno };
  const pagos = new Map();
  const compradores = new Map();
  let retorno;

  async function proveedor(req, ruta) {
    assert.equal(req.headers.get("authorization"), "Bearer de-prueba");
    if (req.method === "GET") {
      const pago = pagos.get(ruta.split("/").pop());
      assert(pago);
      return Response.json(pago);
    }
    const datos = await req.json();
    const pro = ruta === "/checkout/preferences";
    assert(pro || ruta === "/v1/payments");
    const id = datos.external_reference;
    assert.equal(req.headers.get("x-idempotency-key"), id);
    const [orden] = await db.servicio("select status, total, fee from public.checkout_pro_orders where id=$1", [id]);
    assert.equal(orden.status, "creating");
    const monto = pro ? datos.items[0].unit_price : datos.transaction_amount;
    assert.equal(monto, Number(orden.total));
    assert.equal(pro ? datos.marketplace_fee : datos.application_fee, Number(orden.fee));
    assert.equal(monto * 0.10, Number(orden.fee));
    if (pro) {
      retorno = new URL(datos.back_urls.success);
      assert.equal(retorno.origin, entorno.MP_VENTAS_URL.slice(0, -1));
      assert.equal(retorno.searchParams.get("compra"), id);
      assert.equal(retorno.hash, "#/evento/" + datos.items[0].id);
    }
    const pago = {
      id: String(99000 + pagos.size), external_reference: id, collector_id: 101, currency_id: "ARS",
      transaction_amount: monto, status: "approved", transaction_amount_refunded: 0, live_mode: false
    };
    pagos.set(pago.id, pago);
    return Response.json(pro ? { id: "preferencia", sandbox_init_point: "https://proveedor.invalid/pagar" } : pago);
  }

  async function rest(req, ruta, filtro) {
    assert.equal(req.headers.get("apikey"), entorno.SUPABASE_SERVICE_ROLE_KEY);
    if (ruta.startsWith("/rest/v1/rpc/")) {
      const nombre = ruta.split("/").pop();
      assert(["vendedores_reservar", "vendedores_confirmar"].includes(nombre));
      return Response.json(await db.rpc(nombre, await req.json(), null, true));
    }
    const igual = campo => filtro.get(campo)?.replace(/^eq\./, "");
    if (ruta === "/rest/v1/MercadoPago" || ruta === "/rest/v1/MercadoPagoCheckoutAPI") {
      const pro = ruta.endsWith("MercadoPago");
      const tabla = pro ? '"MercadoPago"' : '"MercadoPagoCheckoutAPI"';
      const campo = pro ? "ID usuario" : "socioid";
      const columna = igual("mp_user_id") ? "mp_user_id" : campo;
      const filas = await db.servicio('select * from public.' + tabla + ' where "' + columna + '"=$1', [igual(columna)]);
      return Response.json(filas.map(f => ({
        ...f, expires_at: new Date(Date.now() + 3600000), connected_at: new Date(), expires_in: 3600
      })));
    }
    if (ruta === "/rest/v1/checkout_pro_orders" && req.method === "PATCH") {
      const datos = await req.json();
      const filas = await db.servicio(
        "update public.checkout_pro_orders set status=$1, preference_id=$2, init_point=$3, payment_id=$4 where id=$5 and status=$6 returning id",
        [datos.status, datos.preference_id, datos.init_point, datos.payment_id, igual("id"), igual("status")]
      );
      return Response.json(filas);
    }
    if (ruta === "/rest/v1/checkout_pro_orders") {
      return Response.json(await db.servicio(
        "select id,eventid,status from public.checkout_pro_orders where id=$1 and buyer_id=$2",
        [igual("id"), igual("buyer_id")]));
    }
    if (ruta === "/rest/v1/Tickets") {
      return Response.json(await db.servicio(
        'select qr_token,tipo,used_at from public."Tickets" where checkout_pro_order_id=$1 and "Estado"=$2',
        [igual("checkout_pro_order_id"), igual("Estado")]));
    }
    throw new Error("Ruta de Supabase desconocida");
  }

  globalThis.Deno = { env: { get: k => entorno[k] } };
  globalThis.fetch = async (...args) => {
    const req = new Request(...args);
    const { hostname, pathname, searchParams } = new URL(req.url);
    try {
      if (hostname === "comprador.invalid" && pathname === "/auth/v1/user") {
        const usuario = compradores.get(req.headers.get("authorization"));
        assert(usuario);
        return Response.json(usuario);
      }
      if (hostname === "api.mercadopago.com") return await proveedor(req, pathname);
      if (hostname === "base.invalid") return await rest(req, pathname, searchParams);
      throw new Error("Dominio inesperado");
    } catch (error) {
      console.error("Adaptador Edge local", pathname, error.code || error.name);
      throw error;
    }
  };

  const { checkout, webhook } = cargar();
  const api = async solicitud => {
    const { pathname, datos, comprador } = solicitud;
    if (!pathname.startsWith("/functions/v1/")) return db.api(solicitud);
    assert(["/functions/v1/create-ticket-payment", "/functions/v1/create-checkout-api-payment"].includes(pathname));
    assert(comprador);
    compradores.set("Bearer " + datos.buyer_token, comprador);
    const res = await checkout(pathname.endsWith("create-ticket-payment") ? "pro" : "api")(
      new Request(entorno.SUPABASE_URL + pathname, {
        method: "POST", body: JSON.stringify(datos), headers: { Origin: "https://ventas.passflow.space" }
      })
    );
    assert.equal(res.status, 200);
    return res.json();
  };

  async function notificar(metodo, indice, cambios = {}) {
    const pago = [...pagos.values()][indice];
    Object.assign(pago, cambios);
    const ts = Math.floor(Date.now() / 1000);
    const solicitud = randomUUID();
    const secreto = metodo === "pro" ? entorno.MP_CHECKOUT_PRO_WEBHOOK_SECRET : entorno.MP_CHECKOUT_API_WEBHOOK_SECRET;
    const firma = createHmac("sha256", secreto).update(
      "id:" + pago.id + ";request-id:" + solicitud + ";ts:" + ts + ";").digest("hex");
    const res = await webhook(metodo)(new Request(entorno.SUPABASE_URL + "/?data.id=" + pago.id, {
      method: "POST",
      headers: { "x-signature": "ts=" + ts + ",v1=" + firma, "x-request-id": solicitud },
      body: JSON.stringify({ type: "payment", data: { id: pago.id }, user_id: pago.collector_id })
    }));
    assert.equal(res.status, 200);
    return (await res.json()).status;
  }

  return { api, notificar, retorno: () => retorno.href, restaurar: () => Object.assign(globalThis, originales) };
}
module.exports = { pagos };
