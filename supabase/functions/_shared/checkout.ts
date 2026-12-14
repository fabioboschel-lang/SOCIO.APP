import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { authOptions, config, consultarMP, cuentas, db, entornoConfigurado, entornoValido, env, type Metodo, project, uuid } from "./mp.ts";

// El proyecto de compradores usa su propio Auth. No se aceptan IDs o correos como prueba de identidad.
const buyers = createClient(env("BUYERS_SUPABASE_URL"), env("BUYERS_SUPABASE_PUBLISHABLE_KEY"), authOptions);
const ventas = new URL(env("MP_VENTAS_URL"));
const origins = new Set([ventas.origin, ...env("MP_VENTAS_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean)]);
const callbacks = (env("MP_WEBHOOK_BASE_URL") || project + "/functions/v1").replace(/\/$/, "");

type Reply = (body: unknown, status?: number) => Response;
type Reserva = {
  existing: boolean;
  status: string;
  socio_id: string;
  mp_user_id: string;
  total: number;
  fee: number;
  cantidad: number;
  nombre: string;
  created_at: string;
  expires_at: string;
  init_point: string | null;
  payment_id: string | null;
};

function datosTarjeta(body: Record<string, unknown>, email?: string) {
  const campo = (s: unknown) => typeof s === "string" ? s.trim() : "";
  const token = campo(body.card_token);
  const payment_method_id = campo(body.payment_method_id);
  const installments = Number(body.installments);
  const document = body.payer_identification as Record<string, unknown> | undefined;
  const type = campo(document?.type);
  const number = campo(document?.number);
  if (!token || token.length > 2048 || !payment_method_id || !type || !number ||
    !Number.isInteger(installments) || installments < 1 || installments > 24 ||
    !email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const issuer = Number(body.issuer_id);
  return {
    token, payment_method_id, installments,
    payer: { email, identification: { type, number } },
    ...(Number.isSafeInteger(issuer) && issuer > 0 && { issuer_id: issuer }),
  };
}

async function estado(id: string, comprador: string, reply: Reply) {
  const { data: order, error } = await db.from("checkout_pro_orders").select("id,eventid,status")
    .eq("id", id).eq("buyer_id", comprador).maybeSingle();
  if (error) throw error;
  if (!order) return reply({ error: "Compra inexistente" }, 404);
  let tickets: unknown[] = [];
  if (order.status === "paid") {
    const result = await db.from("Tickets").select("qr_token,tipo,used_at")
      .eq("checkout_pro_order_id", id).eq("Estado", "sí");
    if (result.error) throw result.error;
    tickets = result.data || [];
  }
  return reply({ purchase_id: id, status: order.status, eventid: order.eventid, tickets });
}

function preferencia(id: string, event: string, o: Reserva) {
  const back = new URL(ventas);
  back.searchParams.set("compra", id);
  back.hash = "/evento/" + event;
  return {
    items: [{ id: event, title: "Entradas Passflow", quantity: 1, currency_id: "ARS", unit_price: o.total }],
    marketplace_fee: o.fee,
    external_reference: id,
    notification_url: callbacks + "/mp-webhook?source_news=webhooks",
    back_urls: { success: back.href, failure: back.href, pending: back.href },
    auto_return: "approved",
    expires: true,
    expiration_date_from: o.created_at,
    expiration_date_to: o.expires_at,
  };
}

// Nunca reemplazar la confirmación si el webhook llegó antes que la respuesta de MP.
async function actualizar(id: string, fields: Record<string, unknown>) {
  const { data, error } = await db.from("checkout_pro_orders").update(fields).eq("id", id)
    .eq("status", "creating").select("id");
  if (error) throw error;
  return data?.length === 1;
}

// Si un webhook o un reintento llegó primero, devolver sólo el resultado
// persistido para este comprador, nunca una segunda preferencia ni un cobro nuevo.
async function recuperar(id: string, comprador: string, pro: boolean, o: Reserva, reply: Reply, pago?: string) {
  const { data, error } = await db.from("checkout_pro_orders").select("status,payment_id,init_point")
    .eq("id", id).eq("buyer_id", comprador).maybeSingle();
  if (error || !data) throw Error("Compra no disponible");
  if (pago && data.payment_id !== pago) return reply({ error: "No se pudo verificar el pago." }, 409);
  if (pro && data.status === "paid") return estado(id, comprador, reply);
  if (pro && data.status === "pending" && data.init_point) {
    return reply({ purchase_id: id, init_point: data.init_point });
  }
  if (!pro && data.payment_id && ["paid", "pending"].includes(data.status)) {
    return resultadoTarjeta(id, { ...o, payment_id: data.payment_id, status: data.status }, reply);
  }
  if (["failed", "cancelled", "rejected", "refunded", "charged_back"].includes(data.status)) {
    return reply({ error: "La compra ya finalizó.", status: data.status, purchase_id: id }, 409);
  }
  throw Error("Reintentar la misma compra");
}

function resultadoTarjeta(id: string, o: Reserva, reply: Reply) {
  return reply({
    success: true, purchase_id: id, payment_id: o.payment_id, status: o.status === "paid" ? "approved" : "pending",
    transaction_amount: o.total, application_fee: o.fee, tickets_created: o.cantidad,
  });
}

async function crear(req: Request, metodo: Metodo, reply: Reply) {
  const b = await req.json().catch(() => null);
  if (typeof b?.buyer_token !== "string" || !b.buyer_token) return reply({ error: "Sesión de comprador requerida" }, 401);
  const { data: { user }, error } = await buyers.auth.getUser(b.buyer_token);
  if (error || !user?.id || user.is_anonymous) return reply({ error: "Sesión de comprador inválida" }, 401);

  const pro = metodo === "pro";
  const key = pro ? b.purchase_id : b.idempotency_key;
  const id = typeof key === "string" ? key.toLowerCase() : "";
  if (!uuid.test(id) || b.intento_id != null && b.intento_id !== id) {
    return reply({ error: "Identificador de compra inválido" }, 400);
  }
  if (pro && b.action === "status") return estado(id, user.id, reply);
  const { signature, secret, clientId } = config(metodo);
  if (!signature || !secret || !clientId || !entornoConfigurado()) return reply({ error: "Cobro sin configurar" }, 503);

  const event = String(b.event_id ?? "");
  if (!/^[1-9][0-9]{0,18}$/.test(event) || BigInt(event) > 9223372036854775807n ||
    !Array.isArray(b.tickets) || !b.tickets.length || b.tickets.length > 100) {
    return reply({ error: "Selección inválida" }, 400);
  }
  const items = [];
  let cantidad = 0;
  for (const t of b.tickets) {
    const tipo = typeof t?.tipo === "string" ? t.tipo.trim() : "";
    if (!tipo || tipo.length > 120 || !Number.isInteger(t.cantidad) || t.cantidad < 1 ||
      (cantidad += t.cantidad) > 100) return reply({ error: "Cantidad o tipo inválido" }, 400);
    items.push({ tipo, cantidad: t.cantidad });
  }
  const card = pro ? null : datosTarjeta(b, user.email);
  if (!pro && !card) return reply({ error: "Revisá los datos de pago" }, 400);
  const token = env("VENDEDORES_ATRIBUCION") !== "false" &&
    typeof b.vendedor_token === "string" && /^(?:[0-9a-f]{48}|[A-Za-z0-9]{7})$/.test(b.vendedor_token)
    ? b.vendedor_token : null;
  // La RPC bloquea el evento y persiste precio, unidades, atribución y comisión antes de cualquier cobro.
  const { data, error: reserve } = await db.rpc("vendedores_reservar", {
    p_id: id, p_event: event, p_buyer: user.id, p_items: items, p_metodo: metodo, p_token: token,
  });
  if (reserve) {
    const message = reserve.message === "La comisión fija supera el precio de una entrada."
      ? reserve.message : "No se pudo reservar. Revisá precios, disponibilidad y medio de cobro.";
    return reply({ error: message }, 409);
  }
  const o = data as Reserva;
  const paid = o.status === "paid";
  if (o.existing) {
    if (o.status === "processing") return reply({ status: "pending", purchase_id: id });
    if (paid && pro) return estado(id, user.id, reply);
    if (!pro && (paid || o.status === "pending")) return resultadoTarjeta(id, o, reply);
    if (o.status !== "creating" && o.status !== "pending" || Date.parse(o.expires_at) <= Date.now()) {
      const status = ["creating", "pending"].includes(o.status) ? "expired" : o.status;
      return reply({ error: "La compra ya finalizó o expiró.", status, purchase_id: id }, 409);
    }
    if (pro && o.status === "pending") {
      if (!o.init_point) return reply({ error: "Preferencia en proceso" }, 503);
      return reply({ init_point: o.init_point, purchase_id: id });
    }
  }

  const [cuenta] = await cuentas(metodo, "owner", o.socio_id);
  if (!cuenta || String(cuenta.mp_user_id) !== o.mp_user_id) return reply({ error: "Medio de cobro no disponible" }, 409);
  const payload = pro ? preferencia(id, event, o) : {
    ...card,
    transaction_amount: o.total,
    description: "Entradas para " + (o.nombre || "evento " + event),
    application_fee: o.fee,
    external_reference: id,
    notification_url: callbacks + "/mp-checkout-api-webhook",
  };
  const response = await consultarMP(metodo, cuenta, pro ? "/checkout/preferences" : "/v1/payments", {
    id, body: payload,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    // Un fallo transitorio o de idempotencia conserva el UUID y la reserva para el reintento.
    if ([400, 422].includes(response.status) && !o.existing) {
      if (!await actualizar(id, { status: "failed" })) return recuperar(id, user.id, pro, o, reply);
      return reply({ error: "Mercado Pago rechazó la solicitud.", status: "failed", purchase_id: id }, 400);
    }
    return reply({ error: "No se pudo verificar la solicitud. Reintentá la misma compra.", purchase_id: id }, 502);
  }
  const point = env("MP_LIVE_MODE") === "false" ? result?.sandbox_init_point : result?.init_point;
  if (!result?.id || (pro ? !point : !result.status) ||
    (result.external_reference != null && result.external_reference !== id) ||
    (result.collector_id != null && String(result.collector_id) !== o.mp_user_id) ||
    (!pro && (!entornoValido(result.live_mode) || result.currency_id !== "ARS" ||
    String(result.transaction_amount) !== String(o.total) || !/^[1-9]\d*$/.test(String(result.id))))) {
    return reply({ error: "Respuesta de Mercado Pago incompleta" }, 502);
  }
  if (pro) {
    if (!await actualizar(id, { status: "pending", preference_id: String(result.id), init_point: point })) {
      return recuperar(id, user.id, pro, o, reply);
    }
    return reply({ init_point: point, purchase_id: id });
  }
  // El POST no emite entradas. Solo el webhook autenticado y verificado contra MP puede hacerlo.
  const failed = ["rejected", "cancelled"].includes(result.status);
  if (!await actualizar(id, { status: failed ? "failed" : "pending", payment_id: String(result.id) })) {
    return recuperar(id, user.id, pro, o, reply, String(result.id));
  }
  return reply({
    success: true, purchase_id: id, payment_id: String(result.id), status: result.status,
    status_detail: result.status_detail || null, transaction_amount: o.total,
    application_fee: o.fee, tickets_created: o.cantidad,
  });
}

export function checkout(metodo: Metodo) {
  return async (req: Request) => {
    const origin = req.headers.get("origin");
    const headers = {
      ...(origin && origins.has(origin) && { "Access-Control-Allow-Origin": origin }),
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Cache-Control": "no-store",
      Vary: "Origin",
    };
    const reply: Reply = (body, status = 200) => Response.json(body, { status, headers });
    if (origin && !origins.has(origin)) return reply({ error: "Origen no permitido" }, 403);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (req.method !== "POST") return reply({ error: "Método no permitido" }, 405);
    try {
      return await crear(req, metodo, reply);
    } catch {
      return reply({ error: "No se pudo procesar la compra. Reintentá la misma operación." }, 500);
    }
  };
}
