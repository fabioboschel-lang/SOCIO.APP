import { config, consultarMP, cuentas, db, entornoConfigurado, entornoValido, type Metodo, uuid } from "./mp.ts";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const numero = (n: unknown) => (typeof n === "string" || Number.isSafeInteger(n)) && /^[1-9]\d*$/.test(String(n));
const importe = (n: unknown) => (typeof n === "number" || typeof n === "string") && /^\d{1,13}(\.\d{1,2})?$/.test(String(n));

async function firmado(req: Request, id: string, secret: string) {
  const fields: Record<string, string> = Object.fromEntries((req.headers.get("x-signature") || "").split(",").map((v) => v.trim().split("=", 2)));
  const requestId = req.headers.get("x-request-id");
  if (!requestId || !fields.ts || !/^\d+$/.test(fields.ts) || !/^[a-f0-9]{64}$/i.test(fields.v1 ?? "")) return false;
  const manifest = "id:" + id.toLowerCase() + ";request-id:" + requestId + ";ts:" + fields.ts + ";";
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const digest = Uint8Array.from(fields.v1.match(/../g)!, (pair) => parseInt(pair, 16));
  return crypto.subtle.verify("HMAC", key, digest, encoder.encode(manifest));
}

async function verificar(req: Request, metodo: Metodo) {
  const { signature, clientId } = config(metodo);
  if (!signature || !clientId || !entornoConfigurado()) return reply({ error: "Webhook sin configurar" }, 503);
  const query = new URL(req.url).searchParams;
  const body = await req.json().catch(() => null);
  if (!body) return reply({ error: "Cuerpo inválido" }, 400);
  const type = body.type ?? query.get("type");
  const dispute = type === "chargebacks" || type === "chargeback";
  if (type !== "payment" && !dispute) return reply({ status: "ignored" });
  const id = query.get("data.id") || query.get("id") || "";
  if (!/^[\w-]{1,128}$/.test(id) || !await firmado(req, id, signature)) return reply({ error: "Firma inválida" }, 401);
  if ((!dispute && !numero(id)) || String(body.data?.id) !== id || !numero(body.user_id)) {
    return reply({ error: "Notificación inválida" }, 400);
  }
  if (body.application_id && String(body.application_id) !== clientId) return reply({ status: "ignored_application" });

  // La notificación da una pista de búsqueda. Solo se usa la información consultada al proveedor.
  const collector = String(body.user_id);
  const sellers = await cuentas(metodo, "mp_user_id", collector);
  if (!sellers.length) return reply({ error: "Cuenta no disponible" }, 404);
  for (const cuenta of sellers) {
    let paymentId = id;
    if (dispute) {
      const res = await consultarMP(metodo, cuenta, "/v1/chargebacks/" + encodeURIComponent(id));
      if (!res.ok) continue;
      const chargeback = await res.json();
      if (String(chargeback.id) !== id || !numero(chargeback.payment_id)) return reply({ error: "Contracargo inconsistente" }, 422);
      paymentId = String(chargeback.payment_id);
    }
    const res = await consultarMP(metodo, cuenta, "/v1/payments/" + paymentId);
    if (!res.ok) continue;
    const payment = await res.json();
    if (!entornoValido(payment.live_mode) || String(payment.id) !== paymentId || String(payment.collector_id) !== collector ||
      payment.currency_id !== "ARS" || !importe(payment.transaction_amount)) {
      return reply({ error: "Pago inconsistente" }, 422);
    }
    if (!uuid.test(String(payment.external_reference ?? ""))) return reply({ status: "unrelated_order" });
    const status = String(payment.status);
    // Un pago en curso puede seguir pendiente más allá del vencimiento de la
    // preferencia. La RPC conserva el cupo sin emitir QR ni contabilizar ventas.
    if (!["approved", "refunded", "charged_back", "cancelled", "rejected", "pending", "in_process", "authorized"].includes(status)) {
      return reply({ status: "pending" });
    }
    // Acumulado del proveedor, nunca el delta deducido del orden de llegada de las notificaciones.
    const refunded = payment.transaction_amount_refunded;
    if ((refunded != null && !importe(refunded)) ||
      (payment.status_detail === "partially_refunded" && !(Number(refunded) > 0))) {
      return reply({ error: "Reembolso inconsistente" }, 502);
    }
    const { data, error } = await db.rpc("vendedores_confirmar", {
      p_id: payment.external_reference,
      p_payment: paymentId,
      p_total: String(payment.transaction_amount),
      p_seller: collector,
      p_status: status,
      p_metodo: metodo,
      p_reembolsado: String(refunded ?? 0),
    });
    if (error) throw error;
    if (data === "mismatch" || data === "different_payment") return reply({ error: "El pago no coincide con la compra" }, 422);
    return reply({ received: true, status: data });
  }
  return reply({ error: "No se pudo consultar el pago" }, 502);
}

export function webhook(metodo: Metodo) {
  return async (req: Request) => {
    if (req.method !== "POST") return reply({ error: "Método no permitido" }, 405);
    try {
      return await verificar(req, metodo);
    } catch {
      return reply({ error: "Error al confirmar el pago" }, 500);
    }
  };
}
