import { registrarEvento } from "./analytics.js";
import { supabase } from "./supabase.js";
import { verificarVentas } from "./estadoVentas.js";
import { NavigateUX } from "./NAVIGATEUX/navigateUX.js";
import { GestionUbicacion } from "./GESTIONDESITIOS/ubicacion.js";
import { GestionTickets } from "./GESTIONDESITIOS/tickets.js";
import { GestionFechas } from "./GESTIONDESITIOS/fechas.js";

export function Home(app, initialEvents, navigate) {
  void registrarEvento("view", { interfaz: "home" });
  app.innerHTML = `
    <main class="home-view">
      <header class="home-header">
        <p class="home-brand">PassFlow</p>
        <h1 class="home-title">Mis eventos</h1>
      </header>

      <div id="eventsContainer" class="events-container">
        <p id="eventsStatus" class="events-status" role="status">
          <span class="events-status-indicator" aria-hidden="true"></span>
          Cargando tus eventos...
        </p>
      </div>
    </main>
  `;

  cargarHome(app, navigate, initialEvents);
  NavigateUX(app, "home");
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

export async function obtenerEventos(userId) {
  const { data, error } = await supabase
    .from("Eventos")
    .select("id, nombre, imagen, fecha, ubicacion")
    .eq("ID usuario", userId)
    .order("id", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

async function cargarHome(app, navigate, initialEvents) {
  const eventsContainer = app.querySelector("#eventsContainer");
  const eventsStatus = app.querySelector("#eventsStatus");
  let eventos = initialEvents;

  if (!Array.isArray(eventos)) {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      const userId = data.session?.user?.id;
      if (!userId) {
        if (eventsContainer.isConnected) navigate("sesion");
        return;
      }
      eventos = await obtenerEventos(userId);
    } catch {
      if (!eventsContainer.isConnected) return;
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "event-copy-button";
      retry.textContent = "Reintentar";
      retry.addEventListener("click", () => navigate("home"), { once: true });
      eventsStatus.replaceChildren("No se pudieron obtener los eventos.", retry);
      return;
    }
  }

  if (!eventsContainer.isConnected) return;

  if (!eventos || eventos.length === 0) {
    const crear = document.createElement("button");
    crear.type = "button";
    crear.className = "event-copy-button";
    crear.textContent = "Crear mi primer evento";
    crear.addEventListener("click", () => navigate("create"));
    eventsStatus.replaceChildren("No tenés eventos creados.", crear);
    return;
  }

  eventsStatus.remove();

  const verificadores = [];
  for (const evento of eventos) {
    const card = document.createElement("article");
    card.className = "event-card";

    const image = document.createElement("img");
    image.className = "event-card-image";
    image.alt = evento.nombre ? `Imagen de ${evento.nombre}` : "Imagen del evento";
    image.loading = "lazy";

    if (evento.imagen) {
      image.src = evento.imagen;
      image.addEventListener("error", () => image.remove(), { once: true });

    }

    const cabecera = document.createElement("header");
    cabecera.className = "event-card-header";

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
    if (evento.imagen) cabecera.append(image);
    cabecera.append(content);

    const management = document.createElement("div");
    management.className = "event-management-grid";

    const gestionarEntradas = () => {
      void registrarEvento("manage_tickets_click", { interfaz: "home" });
      GestionTickets(app, evento.id, navigate);
    };

    const managementOptions = [
      {
        label: "Gestionar ubicación",
        action: () => {
          void registrarEvento("manage_location_click", { interfaz: "home" });
          GestionUbicacion(app, evento.id, navigate);
        }
      },
      {
        label: "Gestionar entradas",
        action: gestionarEntradas
      },
      {
        label: "Gestionar fechas",
        action: () => {
          void registrarEvento("manage_date_click", { interfaz: "home" });
          GestionFechas(app, evento.id, navigate);
        }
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

    const linksGrid = document.createElement("div");
    linksGrid.className = "event-links-grid";

    const purchaseSection = document.createElement("div");
    purchaseSection.className = "event-link-section";

    const purchaseLabel = document.createElement("h4");
    purchaseLabel.className = "event-link-heading";
    purchaseLabel.textContent = "Página de venta";

    const purchaseLink = document.createElement("a");
    purchaseLink.className = "event-link";
    purchaseLink.href = "https://ventas.passflow.space/#/evento/" + encodeURIComponent(evento.id);
    purchaseLink.addEventListener("click", () => {
      void registrarEvento("purchase_link_click", { interfaz: "home" });
    });
    purchaseLink.textContent = "Abrir página de venta";
    purchaseLink.target = "_blank";
    purchaseLink.rel = "noopener noreferrer";

    const purchaseCopyButton = document.createElement("button");
    purchaseCopyButton.type = "button";
    purchaseCopyButton.className = "event-copy-button";
    purchaseCopyButton.textContent = "Copiar enlace";
    purchaseCopyButton.setAttribute("aria-label", "Copiar enlace de página de venta");
    purchaseCopyButton.addEventListener("click", async () => {
      void registrarEvento("purchase_copy_click", { interfaz: "home" });
      try {
        await navigator.clipboard.writeText(purchaseLink.href);
        void registrarEvento("purchase_copied", { interfaz: "home" });
        purchaseCopyButton.textContent = "¡Copiado!";
        purchaseCopyButton.setAttribute("aria-label", "Enlace de página de venta copiado");
      } catch (error) {
        console.error("Error copiando el enlace de venta:", error);
        purchaseCopyButton.textContent = "No se pudo copiar";
        purchaseCopyButton.setAttribute("aria-label", "Reintentar copiar enlace de página de venta");
      }
    });

    purchaseSection.append(purchaseLabel, purchaseLink, purchaseCopyButton);

    const scanSection = document.createElement("div");
    scanSection.className = "event-link-section";

    const scanLabel = document.createElement("h4");
    scanLabel.className = "event-link-heading";
    scanLabel.textContent = "Enlace de escaneo";

    const scanLink = document.createElement("a");
    scanLink.className = "event-link";
    const scanBase = "https://qr.passflow.space/?evento=" + encodeURIComponent(evento.id);
    let scanUrl = "";
    async function getScanUrl(rotate = false) {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) throw new Error("Sesión requerida");
      const { data, error } = await supabase.functions.invoke("validate-ticket", {
        body: { action: rotate ? "rotate" : "key", eventid: String(evento.id) },
        headers: { Authorization: "Bearer " + accessToken }
      });
      if (error || !data?.key) throw new Error("No se pudo generar el enlace");
      scanUrl = scanBase + "#clave=" + encodeURIComponent(data.key);
      scanLink.href = scanUrl;
      return scanUrl;
    }
    scanLink.href = scanBase;
    scanLink.addEventListener("click", async (event) => {
      event.preventDefault();
      const popup = window.open("about:blank", "_blank");
      if (popup) popup.opener = null;
      try {
        const url = await getScanUrl();
        if (popup) popup.location.replace(url);
        else window.location.assign(url);
      } catch {
        if (popup) popup.close();
        scanLink.textContent = "No se pudo abrir. Reintentar";
      }
    });
    scanLink.addEventListener("click", () => {
      void registrarEvento("scan_link_click", { interfaz: "home" });
    });
    scanLink.textContent = "Abrir escáner";
    scanLink.target = "_blank";
    scanLink.rel = "noopener noreferrer";

    const scanCopyButton = document.createElement("button");
    scanCopyButton.type = "button";
    scanCopyButton.className = "event-copy-button";
    scanCopyButton.textContent = "Copiar enlace";
    scanCopyButton.setAttribute("aria-label", "Copiar enlace de escáner");
    scanCopyButton.addEventListener("click", async () => {
      void registrarEvento("scan_copy_click", { interfaz: "home" });
      try {
        await navigator.clipboard.writeText(await getScanUrl());
        void registrarEvento("scan_copied", { interfaz: "home" });
        scanCopyButton.textContent = "¡Copiado!";
        scanCopyButton.setAttribute("aria-label", "Enlace de escáner copiado");
      } catch (error) {
        console.error("Error copiando el enlace de escaneo:", error);
        scanCopyButton.textContent = "No se pudo copiar";
        scanCopyButton.setAttribute("aria-label", "Reintentar copiar enlace de escáner");
      }
    });

    const rotateButton = document.createElement("button");
    rotateButton.type = "button";
    rotateButton.className = "event-copy-button";
    rotateButton.textContent = "Renovar enlace";
    rotateButton.addEventListener("click", async () => {
      if (!confirm("¿Invalidar el enlace anterior de escaneo?")) return;
      rotateButton.disabled = true;
      try {
        await getScanUrl(true);
        rotateButton.textContent = "Enlace renovado";
      } catch {
        rotateButton.textContent = "No se pudo renovar";
      } finally {
        rotateButton.disabled = false;
      }
    });
    scanSection.append(scanLabel, scanLink, scanCopyButton, rotateButton);
    linksGrid.append(purchaseSection, scanSection);
    links.append(linksGrid);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "event-edit-button";
    editButton.textContent = "Editar diseño y visualización";
    editButton.addEventListener("click", () => {
      void registrarEvento("edit_click", { interfaz: "home" });
      navigate("m2m", evento.id);
    });

    management.append(editButton);
    const tareas = crearVerificador(gestionarEntradas, () => navigate("mercadopago"), refrescar);
    verificadores.push({ id: String(evento.id), tareas });
    card.append(
      cabecera, tareas.elemento,
      crearGrupo("Administrar evento", management), crearGrupo("Compartir evento", links)
    );
    eventsContainer.appendChild(card);
  }
  void refrescar();

  async function refrescar() {
    for (const { tareas } of verificadores) tareas.cargar();
    const { entradas, pago } = await verificarVentas(eventos);
    if (!eventsContainer.isConnected) return;
    for (const { id, tareas } of verificadores) tareas.actualizar(entradas?.has(id) ?? null, pago);
  }
}

function crearGrupo(titulo, contenido) {
  const grupo = document.createElement("details");
  grupo.className = "event-group";
  const resumen = document.createElement("summary");
  resumen.textContent = titulo;
  grupo.append(resumen, contenido);
  return grupo;
}

function crearVerificador(gestionarEntradas, abrirBilletera, reintentar) {
  const elemento = document.createElement("section");
  elemento.className = "event-readiness";
  elemento.innerHTML = `
    <h3>Prepará la venta</h3>
    <p class="event-progress" role="status"></p>
    <ul>
      <li><span></span><button type="button">Agregar entradas</button></li>
      <li><span></span><button type="button">Ir a Billetera</button></li>
    </ul>
    <button class="event-retry" type="button" hidden>Volver a verificar</button>
  `;
  const progreso = elemento.querySelector(".event-progress");
  const lista = elemento.querySelector("ul");
  const [filaEntradas, filaPago] = lista.children;
  filaEntradas.querySelector("button").addEventListener("click", gestionarEntradas);
  filaPago.querySelector("button").addEventListener("click", abrirBilletera);
  const retry = elemento.querySelector(".event-retry");
  retry.addEventListener("click", reintentar);

  function actualizarFila(fila, valor, textos) {
    fila.dataset.estado = valor === null ? "sin-verificar" : valor ? "completo" : "pendiente";
    fila.querySelector("span").textContent = textos[fila.dataset.estado];
    fila.querySelector("button").hidden = valor !== false;
  }

  return {
    elemento,
    cargar() {
      progreso.textContent = "Verificando entradas y cobros…";
      lista.hidden = true;
      retry.hidden = true;
    },
    actualizar(entradas, pago) {
      actualizarFila(filaEntradas, entradas, {
        completo: "Entradas configuradas", pendiente: "Todavía no hay entradas disponibles",
        "sin-verificar": "Estado de entradas sin verificar"
      });
      actualizarFila(filaPago, pago, {
        completo: "Medio de cobro conectado", pendiente: "Falta conectar un medio de cobro",
        "sin-verificar": "Estado de cobros sin verificar"
      });
      const desconocido = entradas === null || pago === null;
      const pendientes = [entradas, pago].filter(valor => valor === false).length;
      progreso.textContent = desconocido ? "Verificación incompleta" :
        pendientes === 0 ? "Configuración básica completa" :
          pendientes === 1 ? "1 paso pendiente" : "2 pasos pendientes";
      retry.hidden = !desconocido;
      lista.hidden = false;
    }
  };
}
