import { supabase } from "./supabase.js";
import { NavigateUX } from "./NAVIGATEUX/navigateUX.js";

export function Home(app, eventId, navigate) {
  app.innerHTML = \`
    <main class="home-view">
      <header class="home-header">
        <h1 class="home-title">Mis eventos</h1>
        <p class="home-description">Administrá tus eventos y compartí sus enlaces.</p>
      </header>
      <div id="eventsContainer" class="events-container">
        <p id="eventsStatus" class="events-status">Cargando eventos...</p>
      </div>
    </main>
  \`;

  cargarHome(navigate);
  NavigateUX(app);
}

async function cargarHome(navigate) {
  const eventsContainer = document.getElementById("eventsContainer");
  const eventsStatus = document.getElementById("eventsStatus");

  const storedSession = localStorage.getItem("sb-qexgbswdbwlpydolpcll-auth-token");

  if (!storedSession) {
    eventsStatus.textContent = "No hay una sesión local.";
    return;
  }

  let session;

  try {
    session = JSON.parse(storedSession);
  } catch (error) {
    console.error("Sesión local inválida:", error);
    eventsStatus.textContent = "Sesión local inválida.";
    return;
  }

  const userId = session?.user?.id;

  if (!userId) {
    eventsStatus.textContent = "No se encontró el ID de usuario.";
    return;
  }

  const { data: eventos, error } = await supabase
    .from("Eventos")
    .select("id, nombre")
    .eq("ID usuario", userId);

  if (error) {
    console.error("Error obteniendo eventos:", error);
    eventsStatus.textContent = "No se pudieron obtener los eventos.";
    return;
  }

  if (!eventos || eventos.length === 0) {
    eventsStatus.textContent = "No tenés eventos creados.";
    return;
  }

  eventsStatus.remove();

  eventos.forEach((evento) => {
    const card = document.createElement("section");
    card.className = "event-card";

    const title = document.createElement("h2");
    title.className = "event-card-title";
    title.textContent = evento.nombre || "Evento sin nombre";

    const purchaseSection = document.createElement("div");
    purchaseSection.className = "event-link-section";

    const purchaseLabel = document.createElement("h3");
    purchaseLabel.className = "event-link-heading";
    purchaseLabel.textContent = "Página de venta";

    const purchaseDescription = document.createElement("p");
    purchaseDescription.className = "event-link-description";
    purchaseDescription.textContent = "Mostrá este enlace a tus clientes para vender entradas.";

    const purchaseLink = document.createElement("a");
    purchaseLink.className = "event-link";
    purchaseLink.href =
      "https://fabioboschel-lang.github.io/eventos/#/evento/" +
      encodeURIComponent(evento.id);
    purchaseLink.textContent = purchaseLink.href;
    purchaseLink.target = "_blank";
    purchaseLink.rel = "noopener noreferrer";

    purchaseSection.append(purchaseLabel, purchaseDescription, purchaseLink);

    const scanSection = document.createElement("div");
    scanSection.className = "event-link-section";

    const scanLabel = document.createElement("h3");
    scanLabel.className = "event-link-heading";
    scanLabel.textContent = "Enlace de escaneo";

    const scanDescription = document.createElement("p");
    scanDescription.className = "event-link-description";
    scanDescription.textContent = "Compartí este enlace con tu staff para escanear los tickets.";

    const scanLink = document.createElement("a");
    scanLink.className = "event-link";
    scanLink.href =
      "https://fabioboschel-lang.github.io/ValidarTickets/?evento=" +
      encodeURIComponent(evento.id);
    scanLink.textContent = scanLink.href;
    scanLink.target = "_blank";
    scanLink.rel = "noopener noreferrer";

    scanSection.append(scanLabel, scanDescription, scanLink);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "event-edit-button";
    editButton.textContent = "Editar";
    editButton.addEventListener("click", () => {
      navigate("m2m", evento.id);
    });

    card.append(title, purchaseSection, scanSection, editButton);
    eventsContainer.appendChild(card);
  });
}
