import { createClient } from "npm:@supabase/supabase-js@2.120.0";

export type Metodo = "pro" | "api";
export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const env = (name: string) => Deno.env.get(name) || "";
export const project = env("SUPABASE_URL").replace(/\/$/, "");
export const authOptions = { auth: { persistSession: false, autoRefreshToken: false } };
export const db = createClient(project, env("SUPABASE_SERVICE_ROLE_KEY"), authOptions);

export function entornoValido(live: unknown) {
  return typeof live === "boolean" && String(live) === env("MP_LIVE_MODE");
}

export function entornoConfigurado() {
  return ["true", "false"].includes(env("MP_LIVE_MODE"));
}

export function config(metodo: Metodo) {
  return metodo === "pro"
    ? {
      table: "MercadoPago",
      owner: "ID usuario",
      clientId: env("MP_CHECKOUT_PRO_CLIENT_ID"),
      secret: env("MP_CHECKOUT_PRO_CLIENT_SECRET") || env("MERCADOPAGO_CLIENT_SECRET") || env("MP_CLIENT_SECRET"),
      signature: env("MP_CHECKOUT_PRO_WEBHOOK_SECRET") || env("MP_WEBHOOK_SECRET"),
    }
    : {
      table: "MercadoPagoCheckoutAPI",
      owner: "socioid",
      clientId: env("MP_CHECKOUT_API_CLIENT_ID"),
      secret: env("MP_CHECKOUT_API_CLIENT_SECRET"),
      signature: env("MP_CHECKOUT_API_WEBHOOK_SECRET"),
    };
}

// El receptor es siempre el organizador con su autorización del checkout correspondiente.
type Cuenta = {
  "ID usuario"?: string;
  socioid?: string;
  mp_user_id: number | string;
  access_token: string;
  refresh_token: string;
  expires_at?: string;
  connected_at?: string;
  updated_at?: string;
  expires_in?: number;
};

export async function cuentas(metodo: Metodo, filtro: "owner" | "mp_user_id", id: string) {
  const { table, owner } = config(metodo);
  const { data, error } = await db.from(table).select("*").eq(filtro === "owner" ? owner : filtro, id);
  if (error) throw error;
  return data as Cuenta[];
}

async function renovar(metodo: Metodo, cuenta: Cuenta) {
  const { table, owner, clientId, secret } = config(metodo);
  const socio = cuenta["ID usuario"] ?? cuenta.socioid;
  if (!clientId || !secret || !socio || !cuenta.refresh_token) throw Error("Configuración OAuth incompleta");
  const response = await fetch("https://api.mercadopago.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: secret,
      grant_type: "refresh_token",
      refresh_token: cuenta.refresh_token,
    }),
  });
  const t = await response.json().catch(() => ({}));
  if (response.ok && t.access_token && (metodo === "api" || t.refresh_token) &&
    (t.user_id == null && metodo === "api" || String(t.user_id) === String(cuenta.mp_user_id))) {
    const now = new Date();
    const expires = Number(t.expires_in);
    const values = metodo === "pro"
      ? { expires_in: expires, connected_at: now.toISOString(), scope: t.scope, token_type: t.token_type }
      : { expires_at: new Date(now.getTime() + expires * 1000).toISOString(), updated_at: now.toISOString() };
    // No pasar tokens de OAuth como filtros en la URL de PostgREST. Comparar la
    // versión de la autorización evita sobreescribir una renovación simultánea.
    const revision = metodo === "pro" ? "connected_at" : "updated_at";
    const update = db.from(table).update({
      ...values,
      access_token: t.access_token,
      refresh_token: t.refresh_token || cuenta.refresh_token,
    }).eq(owner, socio).eq("mp_user_id", cuenta.mp_user_id);
    const version = cuenta[revision];
    const { data, error } = await (version ? update.eq(revision, version) : update.is(revision, null))
      .select("access_token").maybeSingle();
    if (error) throw error;
    if (data) return String(data.access_token);
  }
  // Si otra llamada rotó las credenciales, usar solo su versión para la misma cuenta MP.
  const [latest] = await cuentas(metodo, "owner", socio);
  if (!latest?.access_token || String(latest.mp_user_id) !== String(cuenta.mp_user_id) ||
    latest.access_token === cuenta.access_token) throw Error("Error de renovación");
  return latest.access_token;
}

export async function consultarMP(
  metodo: Metodo,
  cuenta: Cuenta,
  path: string,
  post?: { id: string; body: unknown },
) {
  const expiry = metodo === "pro"
    ? Date.parse(cuenta.connected_at || "") + Number(cuenta.expires_in) * 1000
    : Date.parse(cuenta.expires_at || "");
  const refresh = !cuenta.access_token || !Number.isFinite(expiry) ||
    expiry <= Date.now() + (metodo === "pro" ? 300_000 : 120_000);
  const send = (token: string) => fetch("https://api.mercadopago.com" + path, {
    method: post ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      ...(post && { "Content-Type": "application/json", "X-Idempotency-Key": post.id }),
    },
    body: post ? JSON.stringify(post.body) : undefined,
  });
  const res = await send(refresh ? await renovar(metodo, cuenta) : cuenta.access_token);
  if (res.status !== 401 || refresh) return res;
  await res.body?.cancel();
  return send(await renovar(metodo, cuenta));
}
