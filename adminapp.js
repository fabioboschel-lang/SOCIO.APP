import { authInicializada } from "./supabase.js";
import { obtenerEventos } from "./home.js";
import { navigate } from "./navigate.js";
import { procesarAutorizacionMercadoPago } from "./mpoauthvalidate.js";

const app = document.getElementById("app");

async function iniciarApp() {
  app.innerHTML = '<main class="home-view"><p class="events-status" role="status">Cargando PassFlow…</p></main>';

  try {
    const session = await authInicializada;
    const feedback = await procesarAutorizacionMercadoPago(session);
    const userId = session?.user?.id;

    if (!userId) {
      navigate("sesion", feedback);
      return;
    }

    if (feedback) {
      navigate("mercadopago", feedback);
      return;
    }

    const eventos = await obtenerEventos(userId);
    if (eventos.length) {
      navigate("home", eventos);
    } else {
      navigate("create");
    }
  } catch {
    app.innerHTML = `
      <main class="home-view">
        <p class="events-status" role="alert">No se pudo cargar el panel.</p>
        <button type="button" id="startup-retry" class="event-copy-button">Reintentar</button>
      </main>
    `;
    app.querySelector("#startup-retry").addEventListener("click", iniciarApp, { once: true });
  }
}

iniciarApp();
