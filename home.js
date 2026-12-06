import { supabase } from "./supabase.js";
import { NavigateUX } from "./NAVIGATEUX/navigateUX.js";
import { GestionUbicacion } from "./GESTIONDESITIOS/ubicacion.js";
import { GestionTickets } from "./GESTIONDESITIOS/tickets.js";
import { GestionFechas } from "./GESTIONDESITIOS/fechas.js";

export function Home(app, eventId, navigate) {
  app.innerHTML = `
    <main class="home-view">
      <header class="home-header">
        <h1 class="home-title">Mis eventos</h1>
        <p class="home-description">Administrá tus eventos y compartí sus enlaces.</p>
      </header>
      <div id="eventsContainer" class="events-container">
        <p id="eventsStatus" class="events-status">Cargando eventos...</p>
      </div>
    </main>
  `;

  cargarHome(app, navigate);
  NavigateUX(app);
}

function formatEventDate(value) {
  if (!value) return "Fecha sin definir";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha sin definir";

  return date.toLocaleString("es-AR", {
    dateStyle: "long",
    timeStyle: "short"
  });
}

async function cargarHome(app, navigate) {
  const eventsContainer = app.querySelector("#eventsContainer");
  const eventsStatus = app.querySelector("#eventsStatus");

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
    .select("id, nombre, imagen, fecha, ubicacion")
    .eq("ID usuario", userId)
    .order("id", { ascending: false });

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
    const card = document.createElement("article");
    card.className = "event-card";

    const image = document.createElement("img");
    image.className = "event-card-image";
    image.alt = evento.nombre ? `Imagen de ${evento.nombre}` : "Imagen del evento";
    image.loading = "lazy";

    if (evento.imagen) {
      image.src = evento.imagen;
      image.addEventListener("error", () => image.remove(), { once: true });
      card.appendChild(image);
    }

    const content = document.createElement("div");
    content.className = "event-card-content";

    const title = document.createElement("h2");
    title.className = "event-card-title";
    title.textContent = evento.nombre || "Evento sin nombre";

    const metadata = document.createElement("div");
    metadata.className = "event-card-metadata";

    const date = document.createElement("p");
    date.textContent = formatEventDate(evento.fecha);

    const location = document.createElement("p");
    location.textContent = evento.ubicacion || "Ubicación sin definir";

    metadata.append(date, location);
    content.append(title, metadata);

    const management = document.createElement("div");
    management.className = "event-management-grid";

    const managementOptions = [
      {
        label: "Ver y gestionar ubicación",
        action: () => GestionUbicacion(app, evento.id, navigate)
      },
      {
        label: "Ver y gestionar tickets",
        action: () => GestionTickets(app, evento.id, navigate)
      },
      {
        label: "Ver y gestionar fechas",
        action: () => GestionFechas(app, evento.id, navigate)
      }
    ];

    managementOptions.forEach((option) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "event-management-button";
      button.textContent = option.label;
      button.addEventListener("click", option.action);
      management.appendChild(button);
    });

    const links = document.createElement("div");
    links.className = "event-links";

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
    purchaseLink.href = "https://fabioboschel-lang.github.io/eventos/#/evento/" + encodeURIComponent(evento.id);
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
    scanLink.href = "https://fabioboschel-lang.github.io/ValidarTickets/?evento=" + encodeURIComponent(evento.id);
    scanLink.textContent = scanLink.href;
    scanLink.target = "_blank";
    scanLink.rel = "noopener noreferrer";

    scanSection.append(scanLabel, scanDescription, scanLink);
    links.append(purchaseSection, scanSection);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "event-edit-button";
    editButton.textContent = "Editar diseño y visualización";
    editButton.addEventListener("click", () => navigate("m2m", evento.id));

    card.append(content, management, links, editButton);
    eventsContainer.appendChild(card);
  });
}
