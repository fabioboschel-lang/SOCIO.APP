// Pruebas de contrato sin --allow-net. Las peticiones salen del código de producción y del SDK real.
for (const [key, value] of Object.entries({
  SUPABASE_URL: "https://db.test",
  SUPABASE_SERVICE_ROLE_KEY: "db-test",
  BUYERS_SUPABASE_URL: "https://compradores.test",
  BUYERS_SUPABASE_PUBLISHABLE_KEY: "compradores-test",
  MP_CHECKOUT_PRO_WEBHOOK_SECRET: "firma-pro",
  MP_CHECKOUT_API_WEBHOOK_SECRET: "firma-api",
  MP_CHECKOUT_PRO_CLIENT_ID: "100",
  MP_CHECKOUT_API_CLIENT_ID: "101",
  MP_CHECKOUT_PRO_CLIENT_SECRET: "test-pro",
  MP_CHECKOUT_API_CLIENT_SECRET: "test-api",
  MP_VENTAS_URL: "https://ventas.test/",
  MP_VENTAS_ORIGINS: "",
  MP_WEBHOOK_BASE_URL: "",
  MP_LIVE_MODE: "false",
  VENDEDORES_ATRIBUCION: "true",
})) Deno.env.set(key, value);

const { checkout } = await import("../_shared/checkout.ts");
const { webhook } = await import("../_shared/webhook.ts");
const orden = "cc25267e-e8f6-40b8-9107-fc45e97b5569";
const token = "e".repeat(48);
const usuario = "cd7744a7-e3b9-465d-985e-8436c17ff588";
const organizador = "ef4018d7-d681-45ea-9da2-d30beca4d56c";
const compra = {
  buyer_id: "ignorar",
  buyer_email: "ignorar@test.test",
  buyer_token: "sesion",
  purchase_id: orden,
  idempotency_key: orden,
  intento_id: orden,
  event_id: "42",
  tickets: [{ tipo: "General", cantidad: 3, precio: 0.01 }],
  card_token: "prueba",
  payment_method_id: "visa",
  payer_identification: { type: "DNI", number: "12345678" },
  installments: 3,
  vendedor_token: token,
  vendedor_id: "ignorar",
  comision: 100,
  application_fee: 1,
  marketplace_fee: 1,
  transaction_amount: 1,
};
type Metodo = "api" | "pro";
type Json = Record<string, unknown>;
function igual(a: unknown, b: unknown) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(JSON.stringify({ recibido: a, esperado: b }));
}

async function notificacion(metodo: Metodo, type = "payment", firmante: string = metodo, additional: Json = {}) {
  const id = type === "payment" ? "123" : "456";
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode("firma-" + firmante),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const ts = Math.floor(Date.now() / 1000);
  const digest = await crypto.subtle.sign("HMAC", key, enc.encode("id:" + id + ";request-id:abc;ts:" + ts + ";"));
  const hash = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
  const req = new Request("https://db.test/?data.id=" + id, {
    method: "POST", headers: { "x-request-id": "abc", "x-signature": "ts=" + ts + ",v1=" + hash },
    body: JSON.stringify({ type, user_id: 99, data: { id }, status: "approved", ...additional }),
  });
  return webhook(metodo)(req);
}
function iniciar(metodo: Metodo, cambios: Json = {}, origin = "https://ventas.test") {
  return checkout(metodo)(new Request("https://db.test/", {
    method: "POST", headers: { origin }, body: JSON.stringify({ ...compra, ...cambios }),
  }));
}

type Peticion = { url: URL; headers: Headers; method: string; body: Json };
class Servicios {
  llamadas: Peticion[] = [];
  reserva: Json = {
    existing: false, status: "creating", total: 30000, fee: 3000, cantidad: 3, socio_id: organizador,
    mp_user_id: "99", nombre: "Evento", created_at: new Date().toISOString(), expires_at: new Date(Date.now()+1800000).toISOString(),
  };
  pago: Json = { id: 123, currency_id: "ARS", status: "approved", live_mode: false, transaction_amount: 30000,
    external_reference: orden, collector_id: 99, transaction_amount_refunded: 0 };
  cliente = { id: usuario, email: "test@comprador.test" };
  estado = "pending";
  reservaError = false;
  respuestaMP = 201;
  resultado = "paid";
  expirada = false;
  carrera = false;
  pagoRegistrado = "123";
  historial(path: string) {
    return this.llamadas.filter((x) => x.url.pathname === path);
  }
  fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    const path = url.pathname;
    const body = req.body ? await req.json() : null;
    this.llamadas.push({ url, method: req.method, headers: req.headers, body });
    if (url.hostname === "compradores.test" && path === "/auth/v1/user") {
      return req.headers.get("Authorization") === "Bearer sesion"
        ? Response.json(this.cliente)
        : Response.json({ message: "Unauthorized" }, { status: 401 });
    }
    if (url.hostname === "db.test") {
      if (path === "/rest/v1/rpc/vendedores_reservar") {
        return this.reservaError
          ? Response.json({ message: "detalle privado" }, { status: 400 })
          : Response.json(this.reserva);
      }
      if (path === "/rest/v1/rpc/vendedores_confirmar") return Response.json(this.resultado);
      if (path.startsWith("/rest/v1/MercadoPago")) {
        if (req.method === "PATCH") return Response.json([{ access_token: "renovado" }]);
        return Response.json([{
          "ID usuario": organizador, socioid: organizador, access_token: "autorizado", refresh_token: "renovar",
          mp_user_id: 99, connected_at: new Date().toISOString(), updated_at: new Date().toISOString(), expires_in: this.expirada ? 0 : 3600,
          expires_at: new Date(Date.now() + (this.expirada ? 0 : 3600000)).toISOString(),
        }]);
      }
      if (path === "/rest/v1/checkout_pro_orders") {
        if (req.method === "PATCH") return Response.json(this.carrera ? [] : [{id:orden}]);
        return Response.json(url.searchParams.get("buyer_id") === "eq." + usuario
          ? [{ id: orden, eventid: 42, status: this.estado, payment_id: this.pagoRegistrado }] : []);
      }
      if (path === "/rest/v1/Tickets") return Response.json([{ qr_token: "prueba", tipo: "General", used_at: null }]);
    }
    if (url.hostname === "api.mercadopago.com") {
      if (path === "/v1/chargebacks/456") return Response.json({ id: 456, payment_id: 123 });
      if (path === "/v1/payments/123") return Response.json(this.pago);
      if (path === "/oauth/token") return Response.json({access_token:"renovado",refresh_token:"nuevo",user_id:99,expires_in:3600});
      if (path === "/v1/payments" || path === "/checkout/preferences") {
        return Response.json(path === "/v1/payments" ? this.pago : { id: "preferencia",
          init_point: "https://live.test/", sandbox_init_point: "https://pagar.test/" },
          { status: this.respuestaMP });
      }
    }
    throw Error("Petición no simulada");
  };
}

function prueba(name: string, run: (s: Servicios) => Promise<void>) {
  Deno.test(name, async () => {
    const real = globalThis.fetch;
    const s = new Servicios();
    globalThis.fetch = s.fetch;
    try {
      await run(s);
    } finally {
      globalThis.fetch = real;
    }
  });
}

const reservar = "/rest/v1/rpc/vendedores_reservar";
const confirmar = "/rest/v1/rpc/vendedores_confirmar";
const registros = "/rest/v1/checkout_pro_orders";
for (const metodo of ["pro", "api"] as const) {
  const pro = metodo === "pro";
  const path = pro ? "/checkout/preferences" : "/v1/payments";
  const cuenta = pro ? "/rest/v1/MercadoPago" : "/rest/v1/MercadoPagoCheckoutAPI";
  prueba(metodo + " | sesión, origen, selección, reserva fallida", async (s) => {
    igual((await iniciar(metodo, {}, "https://ajeno.test")).status, 403);
    igual((await iniciar(metodo, { buyer_token: "" })).status, 401);
    igual((await iniciar(metodo, { buyer_token: "expirado" })).status, 401);
    igual((await iniciar(metodo, { tickets: [{tipo:"General",cantidad:101}] })).status, 400);
    igual((await iniciar(metodo, { intento_id: crypto.randomUUID() })).status, 400);
    igual(s.historial(reservar).length, 0);
    s.reservaError = true;
    const response = await iniciar(metodo);
    igual(response.status, 409);
    igual((await response.text()).includes("privado"), false);
    igual(s.historial(path).length, 0);
  });
  prueba(metodo + " | reserva previa, importes y destinatario del servidor, pago sin emisión", async (s) => {
    const response = await iniciar(metodo);
    igual(response.status, 200);
    igual(response.headers.get("Access-Control-Allow-Origin"), "https://ventas.test");
    igual(s.llamadas.map((x) => x.url.pathname), ["/auth/v1/user",reservar,cuenta,path,registros]);
    igual(s.historial(reservar)[0].body, {
      p_id: orden, p_event: "42", p_buyer: usuario, p_items: [{tipo:"General",cantidad:3}], p_metodo: metodo, p_token: token,
    });
    const {body,headers} = s.historial(path)[0];
    igual(headers.get("X-Idempotency-Key"), orden);
    igual(headers.get("Authorization"), "Bearer autorizado");
    igual(body.external_reference, orden);
    igual(body[pro ? "marketplace_fee" : "application_fee"], 3000);
    igual(body.notification_url, "https://db.test/functions/v1/" + (pro ? "mp-webhook?source_news=webhooks" : "mp-checkout-api-webhook"));
    igual(JSON.stringify(body).includes(token), false);
    igual(JSON.stringify(body).includes("ignorar"), false);
    if (pro) {
      igual((await response.json()).init_point, "https://pagar.test/");
      igual((body.items as Json[])[0].unit_price, 30000);
      igual((body.back_urls as Json).success, "https://ventas.test/?compra="+orden+"#/evento/42");
      igual(body.expiration_date_to, s.reserva.expires_at);
    } else {
      igual(body.transaction_amount, 30000);
      igual((body.payer as Json).email, s.cliente.email);
      igual(body.installments, 3);
    }
    const cambio = s.historial(registros)[0];
    igual(cambio.method, "PATCH");
    igual(cambio.url.searchParams.get("status"), "eq.creating");
    igual(cambio.body.status, "pending");
    igual(s.historial(confirmar).length, 0);
  });
  prueba(metodo + " | compra directa e inválida, reintento recupera reserva", async (s) => {
    for (const vendedor_token of [undefined, "inválido"]) {
      s.respuestaMP = 503;
      igual((await iniciar(metodo,{vendedor_token})).status, 502);
      igual(s.historial(reservar).at(-1)?.body.p_token, null);
      igual(s.historial(registros).length, 0);
    }
    Object.assign(s.reserva, { existing:true, status:"pending", init_point:"https://pagar.test/", payment_id:"123" });
    igual((await iniciar(metodo)).status, 200);
    s.reserva.status = "expired";
    igual((await iniciar(metodo)).status, 409);
    igual(s.historial(path).length, 2);
  });
  prueba(metodo + " | carreras entre entrega de preferencia o pago y webhook", async (s) => {
    s.carrera = true;
    s.estado = "creating";
    const response = await iniciar(metodo);
    igual(response.status, 500);
    igual((await response.json()).init_point, undefined);
    Object.assign(s.reserva, {existing:true,status:"paid"});
    s.estado = "paid";
    const retry = await iniciar(metodo);
    igual((await retry.json()).status, pro ? "paid" : "approved");
    igual(s.historial(path).length, 1);
    igual(s.historial(confirmar).length,0);
  });
  prueba(metodo + " | no reintentar el cobro si la preferencia venció con pago en curso", async (s) => {
    Object.assign(s.reserva, { existing: true, status: "processing", expires_at: new Date(0).toISOString() });
    const response = await iniciar(metodo);
    igual(response.status,200);
    igual(await response.json(), { status: "pending", purchase_id: orden });
    igual(s.historial(path).length,0);
    igual(s.historial(registros).length,0);
  });
  prueba(metodo + " | rotación OAuth de cuenta organizadora", async (s) => {
    s.expirada = true;
    igual((await iniciar(metodo)).status,200);
    igual(s.historial("/oauth/token").length,1);
    const patch = s.historial(cuenta).at(-1)?.url;
    igual(patch?.searchParams.has("refresh_token"), false);
    igual(patch?.searchParams.has(pro ? "connected_at" : "updated_at"), true);
    igual(s.historial(path)[0].headers.get("Authorization"), "Bearer renovado");
  });
  prueba(metodo + " | firma y correlación obligatorias, importe y cuenta verificados", async (s) => {
    igual((await notificacion(metodo,"payment","otro")).status,401);
    igual((await notificacion(metodo,"payment",metodo,{data:{id:"124"}})).status,400);
    igual(s.llamadas.length,0);
    for (const changed of [{currency_id:"USD"},{id:456},{collector_id:100},{transaction_amount:0.001}]) {
      const original = s.pago;
      s.pago = {...original,...changed};
      igual((await notificacion(metodo)).status,422);
      s.pago = original;
    }
    igual(s.historial(confirmar).length,0);
    s.pago.status = "approved";
    s.resultado = "mismatch";
    igual((await notificacion(metodo)).status,422);
  });
  prueba(metodo + " | pago confirmado antes de la respuesta al comprador", async (s) => {
    s.carrera = true;
    s.estado = "paid";
    const r = await iniciar(metodo);
    igual(r.status,200);
    const result = await r.json();
    igual(result.status, pro ? "paid" : "approved");
    igual(result.init_point,undefined);
    igual(s.historial(path).length,1);
    igual(s.historial(confirmar).length,0);
    if (!pro) {
      s.pagoRegistrado = "456";
      igual((await iniciar(metodo)).status,409);
    }
  });
  prueba(metodo + " | pendientes verificados conservan la reserva sin emitir", async (s) => {
    s.resultado = "pending";
    for (const status of ["pending", "in_process", "authorized"]) {
      s.pago.status = status;
      const r = await notificacion(metodo);
      igual((await r.json()).status, "pending");
      igual(s.historial(confirmar).at(-1)?.body.p_status, status);
    }
    igual(s.historial(registros).length,0);
    igual(s.historial("/rest/v1/Tickets").length,0);
  });
  prueba(metodo + " | desactivar atribución sólo afecta nuevas reservas", async (s) => {
    Deno.env.set("VENDEDORES_ATRIBUCION", "false");
    try {
      igual((await iniciar(metodo)).status,200);
      igual(s.historial(reservar)[0].body.p_token,null);
      igual((await notificacion(metodo)).status,200);
      igual(s.historial(confirmar).length,1);
    } finally {
      Deno.env.set("VENDEDORES_ATRIBUCION", "true");
    }
  });
  prueba(metodo + " | sin entorno explícito no se reserva, cobra ni confirma", async (s) => {
    Deno.env.delete("MP_LIVE_MODE");
    try {
      igual((await iniciar(metodo)).status,503);
      igual((await notificacion(metodo)).status,503);
      igual(s.historial(reservar).length,0);
      igual(s.historial(path).length,0);
      igual(s.historial(confirmar).length,0);
    } finally {
      Deno.env.set("MP_LIVE_MODE", "false");
    }
  });
  prueba(metodo + " | concurrentes, confirmación, devolución parcial, total, contracargo", async (s) => {
    const respuestas = await Promise.all([notificacion(metodo),notificacion(metodo)]);
    igual(respuestas.map((r) => r.status),[200,200]);
    const rpc = s.historial(confirmar);
    igual(rpc.length,2);
    igual(rpc[0].body,rpc[1].body);
    igual(rpc[0].body,{p_id:orden,p_payment:"123",p_total:"30000",p_seller:"99",p_status:"approved",p_metodo:metodo,p_reembolsado:"0"});
    s.pago.transaction_amount_refunded = 1050.75;
    igual((await notificacion(metodo)).status,200);
    igual(s.historial(confirmar).at(-1)?.body.p_reembolsado,"1050.75");
    for (const status of ["refunded","charged_back","cancelled","rejected"]) {
      s.pago.status=status;
      s.pago.transaction_amount_refunded = status === "refunded" ? 30000 : 0;
      igual((await notificacion(metodo,status === "charged_back" ? "chargebacks" : "payment")).status,200);
      igual(s.historial(confirmar).at(-1)?.body.p_status,status);
    }
    igual(s.historial("/v1/chargebacks/456").length,1);
    igual(s.historial("/v1/payments/123").length,7);
  });
}
prueba("pro | QR solo del comprador con confirmación persistida", async (s) => {
  igual((await (await iniciar("pro",{action:"status"})).json()).tickets,[]);
  s.estado = "paid";
  igual((await (await iniciar("pro",{action:"status"})).json()).tickets.length,1);
  const [query] = s.historial("/rest/v1/Tickets");
  igual(query.url.searchParams.get("checkout_pro_order_id"), "eq." + orden);
  igual(query.url.searchParams.get("Estado"),"eq.sí");
  igual(s.historial(confirmar).length,0);
});
prueba("api | rechazo y compra sin datos de titular", async (s) => {
  igual((await iniciar("api",{payer_identification:null})).status,400);
  s.pago.status = "rejected";
  igual((await (await iniciar("api")).json()).status,"rejected");
  igual(s.historial(registros)[0].body.status,"failed");
  igual(s.historial(confirmar).length,0);
});

prueba("api | MP no puede asociar un importe o destinatario incorrecto", async (s) => {
  for (const cambio of [{collector_id: 100},{transaction_amount:1},{currency_id:"USD"},{external_reference:crypto.randomUUID()}]) {
    const correcto = s.pago;
    s.pago = { ...correcto, ...cambio };
    igual((await iniciar("api")).status, 502);
    s.pago = correcto;
  }
  igual(s.historial(registros).length, 0);
});
prueba("api | pago de prueba nunca se confirma en modo productivo", async (s) => {
  Deno.env.set("MP_LIVE_MODE", "true");
  try {
    s.pago.live_mode = false;
    igual((await notificacion("api")).status, 422);
    igual(s.historial(confirmar).length, 0);
  } finally {
    Deno.env.set("MP_LIVE_MODE", "false");
  }
});
