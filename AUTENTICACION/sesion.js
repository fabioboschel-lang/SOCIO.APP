import { supabase } from "../supabase.js";
import { registrarEvento } from "../analytics.js";

export function Sesion(app) {

  app.innerHTML = `

    <div class="session-view">

      <div class="session-content">

        <div class="session-brand">
  PassFlow
</div>

<div class="session-description">
  Ticketera especializada en <br> biches y discotecas
</div>

<div class="session-benefits">

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="../IMAGENES/Qrlogo.png"
              alt=""
            >

            <span>
              Vendé entradas online y generá tickets con códigos QR
            </span>
          </div>

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="../IMAGENES/LogoMP.png"
              alt=""
            >

            <span>
              Recibí tus pagos directamente en Mercado Pago
            </span>
          </div>

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="../IMAGENES/Carrito.png"
              alt=""
            >

            <span>
              Ofrecé una experiencia de compra rápida y simple
            </span>
          </div>

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="../IMAGENES/Escanlogo.png"
              alt=""
            >

            <span>
              Delegá el escaneo de entradas a tu equipo
            </span>
          </div>

          <div class="session-benefit">
            <img
              class="benefit-icon"
              src="../IMAGENES/Personalizar.png"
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
        >
          Empezar gratis
        </button>

      </div>

    </div>

  `;

  // La interfaz ya fue renderizada en el DOM.
  registrarEvento("session_view");

  const googleBtn = document.getElementById("googleBtn");
  let redireccionEnCurso = false;

  googleBtn.addEventListener("click", async () => {
    // Bloqueo síncrono: los clics siguientes no se registran ni lanzan otro OAuth.
    if (redireccionEnCurso) return;

    redireccionEnCurso = true;
    googleBtn.disabled = true;

    // Se cuenta una única acción de inicio de redirección, no cada toque físico.
    await registrarEvento("session_start_click");

    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: "https://passflow.space"
        }
      });

      console.log(data);

      if (error) {
        console.error(error);
        alert("No se pudo iniciar sesión.");
        redireccionEnCurso = false;
        googleBtn.disabled = false;
      }
    } catch (error) {
      console.error(error);
      alert("No se pudo iniciar sesión.");
      redireccionEnCurso = false;
      googleBtn.disabled = false;
    }
  });

}
