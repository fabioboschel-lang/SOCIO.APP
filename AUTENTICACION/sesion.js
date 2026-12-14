import { entorno } from "../entorno.js";
import { supabase } from "../supabase.js";
import { registrarEvento } from "../analytics.js";

export function Sesion(app, feedback) {

  app.innerHTML = `
      <div class="session-view">
    <header class="shell brand">Pass<span>Flow</span></header>
    <main>
      <section class="shell hero" aria-labelledby="intro">
        <div class="pitch">
          <h1 id="intro">Llená la pista.<br><em>Vendé online.</em></h1>
          <p>La ticketera para boliches y discotecas. Vendé entradas, recibí tus pagos y agilizá el ingreso con QR.</p>
          <div class="action"><button type="button" class="start" id="googleBtn">Empezar gratis</button><p class="session-feedback" role="status"></p></div>
        </div>
        <figure class="ticket" aria-label="Ejemplo ilustrativo de una entrada digital">
          <div class="ticket-top"><span>PassFlow</span><span>Entrada digital</span></div>
          <strong>Noche<br>de pista</strong>
          <div class="ticket-bottom">
            <div><b>Acceso general</b><small>Entrada de muestra</small></div>
            <img src="./IMAGENES/sesion/qr-ejemplo.png" width="64" height="64" alt="">
          </div>
        </figure>
      </section>
      <section class="shell benefits" aria-label="Beneficios">
        <article><span class="icon" aria-hidden="true">↗</span><div><h2>Vendé desde tu sitio</h2><p>Personalizá tu página de venta.</p></div></article>
        <article><span class="icon" aria-hidden="true">$</span><div><h2>Cobrá en Mercado Pago</h2><p>Recibí los pagos en tu cuenta.</p></div></article>
        <article><span class="icon" aria-hidden="true">✓</span><div><h2>Validá entradas con QR</h2><p>Delegá el escaneo a tu equipo.</p></div></article>
      </section>
    </main>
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
          redirectTo: entorno.retorno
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
