import { supabase } from "../supabase.js";
import { registrarEvento } from "../analytics.js";

export function Sesion(app, feedback) {

  app.innerHTML = `

    <div class="session-view">

      <div class="session-content">

        <div class="session-brand">
  PassFlow
</div>

<div class="session-description">
  Ticketera especializada en boliches y discotecas
</div>

<div class="session-benefits">

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="./IMAGENES/Qrlogo.webp"
              alt=""
            >

            <span>
              Vendé entradas online y generá tickets con códigos QR
            </span>
          </div>

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="./IMAGENES/LogoMP.webp"
              alt=""
            >

            <span>
              Recibí tus pagos directamente en Mercado Pago
            </span>
          </div>

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="./IMAGENES/Carrito.webp"
              alt=""
            >

            <span>
              Ofrecé una experiencia de compra rápida y simple
            </span>
          </div>

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="./IMAGENES/Escanlogo.webp"
              alt=""
            >

            <span>
              Delegá el escaneo de entradas a tu equipo
            </span>
          </div>

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="./IMAGENES/Personalizar.webp"
              alt=""
            >

            <span>
              Creá y personalizá tu propio sitio web
            </span>
          </div>

        </div>

        <button
          id="googleBtn"
          class="google-btn"
          type="button"
        >
          Empezar gratis
        </button>
        <p class="session-feedback" role="status"></p>

      </div>

    </div>

  `;

  void registrarEvento("session_view");

  const googleBtn = app.querySelector("#googleBtn");
  const status = app.querySelector(".session-feedback");
  status.textContent = feedback?.message ?? "";
  let redireccionEnCurso = false;

  function resetearBoton() {
    redireccionEnCurso = false;
    googleBtn.disabled = false;
    googleBtn.textContent = "Empezar gratis";
  }

  googleBtn.addEventListener("click", async () => {
    if (redireccionEnCurso) return;

    redireccionEnCurso = true;
    googleBtn.disabled = true;
    googleBtn.textContent = "Redirigiendo a Google…";
    status.textContent = "";

    void registrarEvento("session_start_click");

    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: "https://passflow.space"
        }
      });

      if (error || !data?.url) throw new Error("OAuth redirect unavailable");
      window.addEventListener("pageshow", event => {
        if (event.persisted) resetearBoton();
      }, { once: true });
    } catch {
      status.textContent = "No se pudo iniciar sesión. Volvé a intentarlo.";
      resetearBoton();
    }
  });

}
