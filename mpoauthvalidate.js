import { registrarEvento } from "./analytics.js";
import { supabase } from "./supabase.js";

const PENDING_KEY = "mp_oauth_pendiente";
const LEGACY_API_STATE_KEY = "mp_oauth_checkout_api_state";
const OAUTH_PARAMETERS = ["code", "state", "error", "error_description", "error_code"];

export function guardarAutorizacionMercadoPago(flow, state, socioid) {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ flow, state, socioid }));
}

export async function procesarAutorizacionMercadoPago(session) {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (!state && !oauthError) return null;

  const socioid = session?.user?.id;
  let pendiente;
  let legacyApiState;
  try {
    pendiente = JSON.parse(sessionStorage.getItem(PENDING_KEY));
    legacyApiState = sessionStorage.getItem(LEGACY_API_STATE_KEY);
  } catch {
    // La sesión OAuth del navegador puede no estar disponible.
  }

  const isLegacyApi = Boolean(state && state === legacyApiState);
  const isLegacyPro = Boolean(state && state === socioid);
  if (!pendiente && !isLegacyApi && !isLegacyPro) return null;

  // Consumir este retorno una sola vez, sin perder otros parámetros de la página.
  for (const parameter of OAUTH_PARAMETERS) url.searchParams.delete(parameter);
  window.history.replaceState(window.history.state, "", url);
  try {
    sessionStorage.removeItem(PENDING_KEY);
    sessionStorage.removeItem(LEGACY_API_STATE_KEY);
  } catch {
    // La ausencia de almacenamiento no impide limpiar el retorno de la URL.
  }

  if (oauthError === "access_denied") {
    return { message: "Se canceló la conexión con Mercado Pago. Podés volver a intentarlo." };
  }

  const fallo = { message: "No se pudo confirmar la conexión con Mercado Pago. Volvé a iniciarla desde la configuración de cobros." };
  if (oauthError || !code || !state || !socioid) return fallo;

  if (pendiente && (pendiente.state !== state || pendiente.socioid !== socioid)) {
    return fallo;
  }

  const esCheckoutApi = pendiente ? pendiente.flow === "api" : isLegacyApi;
  if (!esCheckoutApi && state !== socioid) return fallo;

  try {
    if (esCheckoutApi) {
      const { error } = await supabase.functions.invoke("mp-checkout-api-oauth-callback", {
        body: { code, state, socioid }
      });
      if (error) return fallo;
    } else {
      const response = await fetch(
        "https://qexgbswdbwlpydolpcll.supabase.co/functions/v1/mercadopago-oauth",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, state })
        }
      );
      if (!response.ok) return fallo;
      await response.json();
    }
  } catch {
    return fallo;
  }

  void registrarEvento(esCheckoutApi ? "connected_api" : "connected_pro", { interfaz: "mercadopago" });
  return { message: "Se conectó tu cuenta de Mercado Pago." };
}
