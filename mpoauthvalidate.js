import { supabase } from "./supabase.js";

export async function procesarAutorizacionMercadoPago() {

  const url =
    new URL(window.location.href);

  const code =
    url.searchParams.get("code");

  const state =
    url.searchParams.get("state");

  const oauthError =
    url.searchParams.get("error");

  // No hay parámetros de retorno OAuth.
  if (!code && !state && !oauthError) {
    return false;
  }

  if (oauthError) {
    console.error(
      "Mercado Pago rechazó o canceló la autorización:",
      oauthError,
      url.searchParams.get("error_description")
    );

    return false;
  }

  if (!code || !state) {
    console.error(
      "Respuesta de Mercado Pago incompleta.",
      { code, state }
    );

    return false;
  }

  const stateCheckoutAPI =
    sessionStorage.getItem("mp_oauth_checkout_api_state");

  // Identificar Checkout API mediante el state aleatorio
  // generado antes de iniciar esa autorización.
  if (
    stateCheckoutAPI &&
    state === stateCheckoutAPI
  ) {
    return await procesarCheckoutAPI(code, state);
  }

  // Checkout Pro conserva el state histórico:
  // el ID del usuario autenticado.
  return await procesarCheckoutPro(code, state);
}


/* =========================
   CHECKOUT PRO
   Se conserva el endpoint y
   el cuerpo actuales.
   ========================= */

async function procesarCheckoutPro(code, state) {

  const {
    data: { session },
    error: sessionError
  } = await supabase.auth.getSession();

  if (sessionError || !session?.user?.id) {
    console.error(
      "No se pudo validar la sesión para Checkout Pro:",
      sessionError
    );

    return false;
  }

  if (state !== session.user.id) {
    console.error(
      "El state recibido no corresponde al usuario autenticado."
    );

    return false;
  }

  try {

    const response =
      await fetch(
        "https://qexgbswdbwlpydolpcll.supabase.co/functions/v1/mercadopago-oauth",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            code,
            state
          })
        }
      );

    const data =
      await response.json();

    if (!response.ok) {
      console.error(
        "Error en mercadopago-oauth:",
        data
      );

      return false;
    }

    console.log(
      "Mercado Pago Checkout Pro conectado correctamente:",
      data
    );

    limpiarParametrosOAuth();

    return true;

  } catch (error) {

    console.error(
      "Error enviando autorización de Checkout Pro:",
      error
    );

    return false;
  }
}


/* =========================
   CHECKOUT API
   Nueva Edge Function.
   ========================= */

async function procesarCheckoutAPI(code, state) {

  const {
    data: { session },
    error: sessionError
  } = await supabase.auth.getSession();

  if (sessionError || !session?.user?.id) {
    console.error(
      "No se pudo validar la sesión para Checkout API:",
      sessionError
    );

    return false;
  }

  try {

    const {
      data,
      error
    } = await supabase.functions.invoke(
      "mp-checkout-api-oauth-callback",
      {
        body: {
          code,
          state
        }
      }
    );

    if (error) {
      console.error(
        "Error en mp-checkout-api-oauth-callback:",
        error
      );

      return false;
    }

    console.log(
      "Mercado Pago Checkout API conectado correctamente:",
      data
    );

    sessionStorage.removeItem(
      "mp_oauth_checkout_api_state"
    );

    limpiarParametrosOAuth();

    return true;

  } catch (error) {

    console.error(
      "Error enviando autorización de Checkout API:",
      error
    );

    return false;
  }
}


/* =========================
   LIMPIAR URL
   ========================= */

function limpiarParametrosOAuth() {

  window.history.replaceState(
    {},
    document.title,
    window.location.pathname +
    window.location.hash
  );
}
