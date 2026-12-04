import { NavigateUX } from "./NAVIGATEUX/navigateUX.js";

const MP_CHECKOUT_API_CLIENT_ID =
  "REEMPLAZAR_CON_CLIENT_ID_DE_CHECKOUT_API";

const MP_REDIRECT_URI =
  "https://fabioboschel-lang.github.io/SOCIO.APP/";

const MP_SESSION_KEY =
  "sb-qexgbswdbwlpydolpcll-auth-token";

export function MercadoPago(app) {

  app.innerHTML = `

    <div class="mercadopago-view">

      <h1 class="mercadopago-title">
        Conectá tu cuenta de Mercado Pago
      </h1>

      <div class="mercadopago-options">

        <section class="mercadopago-card">

          <h2 class="mercadopago-card-title">
            Mercado Pago Checkout Pro
          </h2>

          <p class="mercadopago-card-description">
            Conectá tu cuenta para recibir los pagos de tus eventos mediante Checkout Pro.
          </p>

          <button
            id="mercadopagoBtn"
            class="mercadopago-btn"
            type="button"
          >
            Autorizar Checkout Pro
          </button>

        </section>

        <section class="mercadopago-card">

          <h2 class="mercadopago-card-title">
            Mercado Pago Checkout API
          </h2>

          <p class="mercadopago-card-description">
            Conectá tu cuenta para habilitar el procesamiento de pagos mediante Checkout API.
          </p>

          <button
            id="mercadopagoCheckoutApiBtn"
            class="mercadopago-btn mercadopago-btn-api"
            type="button"
          >
            Autorizar Checkout API
          </button>

        </section>

      </div>

    </div>

  `;

  NavigateUX(app);

  document
    .getElementById("mercadopagoBtn")
    .addEventListener("click", iniciarAutorizacionCheckoutPro);

  document
    .getElementById("mercadopagoCheckoutApiBtn")
    .addEventListener("click", iniciarAutorizacionCheckoutAPI);
}


/* =========================
   OBTENER USUARIO LOCAL
   ========================= */

function obtenerUsuarioDeSesionLocal() {

  const storedSession =
    localStorage.getItem(MP_SESSION_KEY);

  if (!storedSession) {
    alert("No hay una sesión local.");
    return null;
  }

  let session;

  try {
    session = JSON.parse(storedSession);
  } catch (error) {
    console.error("Sesión local inválida:", error);
    alert("Sesión local inválida.");
    return null;
  }

  const userId =
    session?.user?.id;

  if (!userId) {
    alert("No se encontró el ID de usuario.");
    return null;
  }

  return userId;
}


/* =========================
   CHECKOUT PRO
   Se conserva el state actual
   para no alterar la integración.
   ========================= */

function iniciarAutorizacionCheckoutPro() {

  const userId =
    obtenerUsuarioDeSesionLocal();

  if (!userId) return;

  const clientId =
    "3944581132326328";

  const authorizationUrl =
    new URL("https://auth.mercadopago.com.ar/authorization");

  authorizationUrl.searchParams.set("client_id", clientId);
  authorizationUrl.searchParams.set("response_type", "code");
  authorizationUrl.searchParams.set("platform_id", "mp");
  authorizationUrl.searchParams.set("redirect_uri", MP_REDIRECT_URI);
  authorizationUrl.searchParams.set("state", userId);

  window.location.href =
    authorizationUrl.toString();
}


/* =========================
   CHECKOUT API
   State aleatorio e independiente
   del flujo Checkout Pro.
   ========================= */

function iniciarAutorizacionCheckoutAPI() {

  const userId =
    obtenerUsuarioDeSesionLocal();

  if (!userId) return;

  if (
    !MP_CHECKOUT_API_CLIENT_ID ||
    MP_CHECKOUT_API_CLIENT_ID ===
      "REEMPLAZAR_CON_CLIENT_ID_DE_CHECKOUT_API"
  ) {
    alert(
      "Falta configurar el Client ID de producción de Checkout API en mercadopago.js."
    );
    return;
  }

  const stateBytes =
    new Uint8Array(32);

  crypto.getRandomValues(stateBytes);

  const state =
    Array.from(stateBytes)
      .map(byte => byte.toString(16).padStart(2, "0"))
      .join("");

  sessionStorage.setItem(
    "mp_oauth_checkout_api_state",
    state
  );

  const authorizationUrl =
    new URL("https://auth.mercadopago.com.ar/authorization");

  authorizationUrl.searchParams.set(
    "client_id",
    MP_CHECKOUT_API_CLIENT_ID
  );

  authorizationUrl.searchParams.set(
    "response_type",
    "code"
  );

  authorizationUrl.searchParams.set(
    "platform_id",
    "mp"
  );

  authorizationUrl.searchParams.set(
    "redirect_uri",
    MP_REDIRECT_URI
  );

  authorizationUrl.searchParams.set(
    "state",
    state
  );

  window.location.href =
    authorizationUrl.toString();
}
