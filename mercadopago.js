import { registrarEvento } from "./analytics.js";
import { NavigateUX } from "./NAVIGATEUX/navigateUX.js";
import { guardarAutorizacionMercadoPago } from "./mpoauthvalidate.js";
import { supabase } from "./supabase.js";

const CLIENT_IDS = { pro: "3944581132326328", api: "3241047414929535" };
const MP_REDIRECT_URI = "https://passflow.space/";

export function MercadoPago(app, feedback) {

  app.innerHTML = `

    <div class="mercadopago-view">

      <header class="mercadopago-header">
        <h1 class="mercadopago-title">
          Billetera
        </h1>

        <p class="mercadopago-intro">
          Podés conectar uno o ambos métodos de Mercado Pago.
        </p>
      </header>

      <p class="mercadopago-feedback" role="status"></p>

      <div class="mercadopago-options">

        <section class="mercadopago-card">

          <div class="mercadopago-card-heading">
            <div class="mercadopago-brand-mark" aria-hidden="true">MP</div>

            <div class="mercadopago-card-heading-text">
              <h2 class="mercadopago-card-title">App de Mercado Pago</h2>
            </div>

            <span class="mercadopago-method-tag">Checkout Pro</span>
          </div>

          <p class="mercadopago-card-description">
            Tus clientes pagan desde su cuenta de Mercado Pago.
          </p>

          <details class="mercadopago-steps">
            <summary>¿Cómo se conecta?</summary>

            <ol>
              <li>Iniciá sesión en Mercado Pago con la cuenta que querés vincular.</li>
              <li>Autorizá la conexión para volver a PassFlow.</li>
            </ol>
          </details>

          <button
            id="mercadopagoBtn"
            class="mercadopago-btn"
            type="button"
          >
            Conectar pagos en la app
            <span aria-hidden="true">→</span>
          </button>

        </section>

        <section class="mercadopago-card">

          <div class="mercadopago-card-heading">
            <div class="mercadopago-brand-mark" aria-hidden="true">MP</div>

            <div class="mercadopago-card-heading-text">
              <h2 class="mercadopago-card-title">Tarjetas de débito y crédito</h2>
            </div>

            <span class="mercadopago-method-tag">Checkout API</span>
          </div>

          <p class="mercadopago-card-description">
            Tus clientes pagan con tarjeta durante la compra en PassFlow.
          </p>

          <details class="mercadopago-steps">
            <summary>¿Cómo se conecta?</summary>

            <ol>
              <li>Iniciá sesión en Mercado Pago con la cuenta que querés vincular.</li>
              <li>Autorizá la conexión para volver a PassFlow.</li>
            </ol>
          </details>

          <button
            id="mercadopagoCheckoutApiBtn"
            class="mercadopago-btn mercadopago-btn-api"
            type="button"
          >
            Conectar pagos con tarjeta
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

  NavigateUX(app, "mercadopago");
  void registrarEvento("view", { interfaz: "mercadopago" });

  const proButton = app.querySelector("#mercadopagoBtn");
  const apiButton = app.querySelector("#mercadopagoCheckoutApiBtn");
  const status = app.querySelector(".mercadopago-feedback");
  status.textContent = feedback?.message ?? "";

  proButton.addEventListener("click", () => iniciar("pro"));
  apiButton.addEventListener("click", () => iniciar("api"));

  function resetearBotones() {
    proButton.disabled = false;
    apiButton.disabled = false;
  }

  async function iniciar(flow) {
    if (proButton.disabled) return;
    void registrarEvento(flow === "pro" ? "authorize_pro_click" : "authorize_api_click", { interfaz: "mercadopago" });
    proButton.disabled = true;
    apiButton.disabled = true;
    status.textContent = "Redirigiendo a Mercado Pago…";

    try {
      const { data, error } = await supabase.auth.getSession();
      if (!proButton.isConnected) return;
      const socioid = data?.session?.user?.id;
      if (error || !socioid) {
        status.textContent = "Iniciá sesión de nuevo para conectar Mercado Pago.";
        resetearBotones();
        return;
      }

      let state = generarState();
      if (flow === "pro") {
        const { data: result, error: startError } = await supabase.functions.invoke("mercadopago-oauth", { body: { action: "start" }, headers: { Authorization: "Bearer " + data.session.access_token } });
        if (startError || !result?.success || !result.state) {
          let message = "No se pudo iniciar la autorización de Checkout Pro.";
          try {
            const detail = await startError?.context?.json();
            if (typeof detail?.error === "string") message = detail.error;
          } catch {}
          throw new Error(message);
        }
        state = result.state;
      }
      guardarAutorizacionMercadoPago(flow, state, socioid);

      const authorizationUrl = new URL("https://auth.mercadopago.com.ar/authorization");
      authorizationUrl.search = new URLSearchParams({
        client_id: CLIENT_IDS[flow],
        response_type: "code",
        platform_id: "mp",
        redirect_uri: MP_REDIRECT_URI,
        state
      });

      window.location.assign(authorizationUrl);
      window.addEventListener("pageshow", event => {
        if (!event.persisted) return;
        status.textContent = "";
        resetearBotones();
      }, { once: true });
    } catch (error) {
      status.textContent = flow === "pro" && error instanceof Error ? error.message : "No se pudo abrir Mercado Pago. Volvé a intentarlo.";
      resetearBotones();
    }
  }
}

function generarState() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}
