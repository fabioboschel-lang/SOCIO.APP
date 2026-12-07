import { NavigateUX } from "./NAVIGATEUX/navigateUX.js";

const MP_CHECKOUT_API_CLIENT_ID =
  "3241047414929535";

const MP_REDIRECT_URI =
  "https://passflow.space/";

const MP_SESSION_KEY =
  "sb-qexgbswdbwlpydolpcll-auth-token";

export function MercadoPago(app) {

  app.innerHTML = `

    <div class="mercadopago-view">

      <header class="mercadopago-header">
        <span class="mercadopago-eyebrow">CONFIGURACIÓN DE COBROS</span>

        <h1 class="mercadopago-title">
          Tus formas de recibir dinero
        </h1>

        <p class="mercadopago-intro">
          Elegí cómo querés que tus clientes paguen las entradas de tus eventos.
          Podés conectar más de un método.
        </p>
      </header>

      <div class="mercadopago-options">

        <section class="mercadopago-card">

          <div class="mercadopago-card-heading">
            <div class="mercadopago-brand-mark" aria-hidden="true">MP</div>

            <div class="mercadopago-card-heading-text">
              <span class="mercadopago-card-kicker">MERCADO PAGO</span>
              <h2 class="mercadopago-card-title">A través de la app de Mercado Pago</h2>
            </div>

            <span class="mercadopago-method-tag">Checkout Pro</span>
          </div>

          <p class="mercadopago-card-description">
            Tus clientes podrán pagar desde sus cuentas de Mercado Pago
            y completar la compra en un entorno seguro de la plataforma.
          </p>

          <details class="mercadopago-steps">
            <summary>¿Cómo se conecta?</summary>

            <ol>
              <li>Hacé clic en <strong>Agregar método de pago</strong>.</li>
              <li>Te vamos a redirigir al sitio oficial de Mercado Pago.</li>
              <li>Iniciá sesión con la cuenta que querés vincular.</li>
              <li>Revisá y autorizá la conexión con Passflow.</li>
              <li>Al finalizar, volverás automáticamente a Passflow.</li>
            </ol>
          </details>

          <button
            id="mercadopagoBtn"
            class="mercadopago-btn"
            type="button"
          >
            Agregar método de pago
            <span aria-hidden="true">→</span>
          </button>

        </section>

        <section class="mercadopago-card">

          <div class="mercadopago-card-heading">
            <div class="mercadopago-brand-mark" aria-hidden="true">MP</div>

            <div class="mercadopago-card-heading-text">
              <span class="mercadopago-card-kicker">MERCADO PAGO</span>
              <h2 class="mercadopago-card-title">A través de tarjetas de débito y crédito</h2>
            </div>

            <span class="mercadopago-method-tag">Checkout API</span>
          </div>

          <p class="mercadopago-card-description">
            Tus clientes podrán ingresar los datos de sus tarjetas y pagar
            directamente durante el proceso de compra en Passflow.
          </p>

          <details class="mercadopago-steps">
            <summary>¿Cómo se conecta?</summary>

            <ol>
              <li>Hacé clic en <strong>Agregar método de pago</strong>.</li>
              <li>Te vamos a redirigir al sitio oficial de Mercado Pago.</li>
              <li>Iniciá sesión con la cuenta que querés vincular.</li>
              <li>Revisá y autorizá la conexión con Passflow.</li>
              <li>Al finalizar, volverás automáticamente a Passflow.</li>
            </ol>
          </details>

          <button
            id="mercadopagoCheckoutApiBtn"
            class="mercadopago-btn mercadopago-btn-api"
            type="button"
          >
            Agregar método de pago
            <span aria-hidden="true">→</span>
          </button>

        </section>

      </div>

      <p class="mercadopago-security-note">
        <span aria-hidden="true">⌑</span>
        La autorización se realiza en el sitio oficial de Mercado Pago.
      </p>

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
