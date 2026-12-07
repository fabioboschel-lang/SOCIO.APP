import { supabase } from "./supabase.js";
import { NavigateUX } from "./NAVIGATEUX/navigateUX.js";
import { GestionUbicacion } from "./GESTIONDESITIOS/ubicacion.js";
import { GestionTickets } from "./GESTIONDESITIOS/tickets.js";
import { GestionFechas } from "./GESTIONDESITIOS/fechas.js";

export function Home(app, eventId, navigate) {
  app.innerHTML = `
    <main class="home-view">
      <header class="home-header">
        <span class="home-eyebrow">PANEL DE ADMINISTRACIÓN</span>
        <h1 class="home-title">Mis eventos</h1>
        <p class="home-description">Administrá tus eventos, gestioná sus detalles y compartí sus enlaces.</p>
      </header>

      <div id="eventsContainer" class="events-container">
        <p id="eventsStatus" class="events-status">
          <span class="events-status-indicator" aria-hidden="true"></span>
          Cargando tus eventos...
        </p>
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
    date.className = "event-card-date";
    date.textContent = formatEventDate(evento.fecha);

    const location = document.createElement("p");
    location.className = "event-card-location";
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

    const linksHeader = document.createElement("div");
    linksHeader.className = "event-links-header";

    const linksTitle = document.createElement("h3");
    linksTitle.className = "event-links-title";
    linksTitle.textContent = "Compartir evento";

    const linksSubtitle = document.createElement("p");
    linksSubtitle.className = "event-links-subtitle";
    linksSubtitle.textContent = "Accesos directos para tus clientes y tu equipo.";

    linksHeader.append(linksTitle, linksSubtitle);

    const linksGrid = document.createElement("div");
    linksGrid.className = "event-links-grid";

    const purchaseSection = document.createElement("div");
    purchaseSection.className = "event-link-section";

    const purchaseLabel = document.createElement("h4");
    purchaseLabel.className = "event-link-heading";
    purchaseLabel.textContent = "Página de venta";

    const purchaseDescription = document.createElement("p");
    purchaseDescription.className = "event-link-description";
    purchaseDescription.textContent = "Compartí este enlace con tus clientes para vender entradas.";

    const purchaseLink = document.createElement("a");
    purchaseLink.className = "event-link";
    purchaseLink.href = "https://fabioboschel-lang.github.io/eventos/#/evento/" + encodeURIComponent(evento.id);
    purchaseLink.textContent = purchaseLink.href;
    purchaseLink.target = "_blank";
    purchaseLink.rel = "noopener noreferrer";

    const purchaseCopyButton = document.createElement("button");
    purchaseCopyButton.type = "button";
    purchaseCopyButton.className = "event-copy-button";
    purchaseCopyButton.textContent = "Copiar enlace";
    purchaseCopyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(purchaseLink.href);
        purchaseCopyButton.textContent = "¡Copiado!";
      } catch (error) {
        console.error("Error copiando el enlace de venta:", error);
        purchaseCopyButton.textContent = "No se pudo copiar";
      }
    });

    purchaseSection.append(purchaseLabel, purchaseDescription, purchaseLink, purchaseCopyButton);

    const scanSection = document.createElement("div");
    scanSection.className = "event-link-section";

    const scanLabel = document.createElement("h4");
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

    const scanCopyButton = document.createElement("button");
    scanCopyButton.type = "button";
    scanCopyButton.className = "event-copy-button";
    scanCopyButton.textContent = "Copiar enlace";
    scanCopyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(scanLink.href);
        scanCopyButton.textContent = "¡Copiado!";
      } catch (error) {
        console.error("Error copiando el enlace de escaneo:", error);
        scanCopyButton.textContent = "No se pudo copiar";
      }
    });

    scanSection.append(scanLabel, scanDescription, scanLink, scanCopyButton);
    linksGrid.append(purchaseSection, scanSection);
    links.append(linksHeader, linksGrid);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "event-edit-button";
    editButton.textContent = "Editar diseño y visualización";
    editButton.addEventListener("click", () => navigate("m2m", evento.id));

    card.append(content, management, links, editButton);
    eventsContainer.appendChild(card);
  });
}
