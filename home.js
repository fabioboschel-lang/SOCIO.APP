import { entorno } from "./entorno.js";
import { registrarEvento } from "./analytics.js";
import { supabase } from "./supabase.js";
import { verificarVentas } from "./estadoVentas.js";
import { NavigateUX } from "./NAVIGATEUX/navigateUX.js";
import { GestionUbicacion } from "./GESTIONDESITIOS/ubicacion.js";
import { GestionTickets } from "./GESTIONDESITIOS/tickets.js";
import { GestionFechas } from "./GESTIONDESITIOS/fechas.js";
import { VENDEDORES_ACTIVOS } from "./VENDEDORES/config.js";
import { actualizarVendedores, bloqueVendedores } from "./VENDEDORES/inicio.js";

const iconos = {
  editar: '<path d="m4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4"/>',
  entradas: '<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4V7Z"/><path d="M15 7v2m0 2v2m0 2v2"/>',
  fecha: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  lugar: '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  venta: '<path d="M4 8h16l-1 12H5L4 8Zm5 1V6a3 3 0 0 1 6 0v3"/>',
  escaneo: '<path d="M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5m5-4h8"/>',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h1"/>',
  listo: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  billetera: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18m-6 5h2"/>',
  aviso: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4m0 4h.01"/>'
};

function icono(nombre) {
  return `<svg class="event-icon" viewBox="0 0 24 24" width="20" height="20"
    fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"
    stroke-linejoin="round" aria-hidden="true">${iconos[nombre]}</svg>`;
}

function rotular(control, dibujo, texto) {
  control.innerHTML = icono(dibujo);
  if (!texto) return;
  const etiqueta = document.createElement("span");
  etiqueta.textContent = texto;
  control.append(etiqueta);
}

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
    timeStyle: "short",
    hourCycle: "h23"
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
  const vendedores = new Map();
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
    rotular(date, "fecha", formatEventDate(evento.fecha));

    const location = document.createElement("p");
    location.className = "event-card-location";
    rotular(location, "lugar", evento.ubicacion || "Ubicación sin definir");

    metadata.append(date, location);
    content.append(title, metadata);
    if (evento.imagen) cabecera.append(image);
    cabecera.append(content);

    const management = document.createElement("div");
    management.className = "event-management-grid";
    management.setAttribute("role", "group");
    management.setAttribute("aria-label", "Administrar evento");

    const gestionarEntradas = () => {
      void registrarEvento("manage_tickets_click", { interfaz: "home" });
      GestionTickets(app, evento.id, navigate);
    };

    const managementOptions = [
      {
        label: "Ubicación", accesible: "Gestionar ubicación", dibujo: "lugar",
        action: () => {
          void registrarEvento("manage_location_click", { interfaz: "home" });
          GestionUbicacion(app, evento.id, navigate);
        }
      },
      {
        label: "Entradas", accesible: "Gestionar entradas", dibujo: "entradas",
        action: gestionarEntradas
      },
      {
        label: "Fecha", accesible: "Gestionar fecha", dibujo: "fecha",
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
      rotular(button, option.dibujo, option.label);
      button.setAttribute("aria-label", option.accesible);
      button.addEventListener("click", option.action);
      management.appendChild(button);
    });

    const linksGrid = document.createElement("div");
    linksGrid.className = "event-links-grid";
    linksGrid.setAttribute("role", "group");
    linksGrid.setAttribute("aria-label", "Compartir evento");
    const estadoCopia = document.createElement("span");
    estadoCopia.className = "event-copy-status";
    estadoCopia.setAttribute("role", "status");

    function indicarCopia(boton, dibujo, mensaje) {
      rotular(boton, dibujo);
      boton.setAttribute("aria-label", mensaje);
      boton.title = mensaje;
      estadoCopia.textContent = mensaje;
    }


    const purchaseSection = document.createElement("div");
    purchaseSection.className = "event-link-section";

    const purchaseLink = document.createElement("a");
    purchaseLink.className = "event-link";
    purchaseLink.href = entorno.ventas + "#/evento/" + encodeURIComponent(evento.id);
    purchaseLink.addEventListener("click", () => {
      void registrarEvento("purchase_link_click", { interfaz: "home" });
    });
    rotular(purchaseLink, "venta", "Venta");
    purchaseLink.setAttribute("aria-label", "Abrir página de venta");
    purchaseLink.target = "_blank";
    purchaseLink.rel = "noopener noreferrer";

    const purchaseCopyButton = document.createElement("button");
    purchaseCopyButton.type = "button";
    purchaseCopyButton.className = "event-copy-button";
    rotular(purchaseCopyButton, "copiar", "");
    purchaseCopyButton.setAttribute("aria-label", "Copiar enlace de página de venta");
    purchaseCopyButton.title = "Copiar enlace de página de venta";
    purchaseCopyButton.addEventListener("click", async () => {
      void registrarEvento("purchase_copy_click", { interfaz: "home" });
      try {
        await navigator.clipboard.writeText(purchaseLink.href);
        void registrarEvento("purchase_copied", { interfaz: "home" });
        indicarCopia(purchaseCopyButton, "listo", "Enlace de página de venta copiado");
      } catch (error) {
        console.error("Error copiando el enlace de venta:", error);
        indicarCopia(purchaseCopyButton, "aviso", "Reintentar copiar enlace de página de venta");
      }
    });

    purchaseSection.append(purchaseLink, purchaseCopyButton);

    const scanSection = document.createElement("div");
    scanSection.className = "event-link-section";

    const scanLink = document.createElement("a");
    scanLink.className = "event-link";
    const scanBase = entorno.scanner + "?evento=" + encodeURIComponent(evento.id);
    async function getScanUrl() {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) throw new Error("Sesión requerida");
      const { data, error } = await supabase.functions.invoke("validate-ticket", {
        body: { action: "key", eventid: String(evento.id) },
        headers: { Authorization: "Bearer " + accessToken }
      });
      if (error || !data?.key) throw new Error("No se pudo generar el enlace");
      const scanUrl = scanBase + "#clave=" + encodeURIComponent(data.key);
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
        rotular(scanLink, "escaneo", "Reintentar escáner");
      }
    });
    scanLink.addEventListener("click", () => {
      void registrarEvento("scan_link_click", { interfaz: "home" });
    });
    rotular(scanLink, "escaneo", "Escáner");
    scanLink.setAttribute("aria-label", "Abrir escáner");
    scanLink.target = "_blank";
    scanLink.rel = "noopener noreferrer";

    const scanCopyButton = document.createElement("button");
    scanCopyButton.type = "button";
    scanCopyButton.className = "event-copy-button";
    rotular(scanCopyButton, "copiar", "");
    scanCopyButton.setAttribute("aria-label", "Copiar enlace de escáner");
    scanCopyButton.title = "Copiar enlace de escáner";
    scanCopyButton.addEventListener("click", async () => {
      void registrarEvento("scan_copy_click", { interfaz: "home" });
      try {
        await navigator.clipboard.writeText(await getScanUrl());
        void registrarEvento("scan_copied", { interfaz: "home" });
        indicarCopia(scanCopyButton, "listo", "Enlace de escáner copiado");
      } catch (error) {
        console.error("Error copiando el enlace de escaneo:", error);
        indicarCopia(scanCopyButton, "aviso", "Reintentar copiar enlace de escáner");
      }
    });

    scanSection.append(scanLink, scanCopyButton);
    linksGrid.append(purchaseSection, scanSection, estadoCopia);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "event-edit-button";
    rotular(editButton, "editar", "Editar página de venta");
    editButton.addEventListener("click", () => {
      void registrarEvento("edit_click", { interfaz: "home" });
      navigate("m2m", evento.id);
    });

    cabecera.append(editButton);
    const tareas = crearVerificador(gestionarEntradas, () => navigate("mercadopago"), refrescar);
    verificadores.push({ id: String(evento.id), tareas });
    card.append(cabecera, tareas.elemento, management);
    if (VENDEDORES_ACTIVOS) {
      const bloque = bloqueVendedores(evento.id, navigate);
      vendedores.set(String(evento.id), bloque);
      card.append(bloque);
    }
    card.append(linksGrid);
    eventsContainer.appendChild(card);
  }
  void refrescar();
  if (vendedores.size) void actualizarVendedores(vendedores);

  async function refrescar() {
    for (const { tareas } of verificadores) tareas.cargar();
    const { entradas, pago } = await verificarVentas(eventos);
    if (!eventsContainer.isConnected) return;
    for (const { id, tareas } of verificadores) tareas.actualizar(entradas?.has(id) ?? null, pago);
  }
}

function crearVerificador(gestionarEntradas, abrirBilletera, reintentar) {
  const elemento = document.createElement("section");
  elemento.className = "event-readiness";
  elemento.innerHTML = `
    <div class="event-readiness-heading" role="status">
      <span class="event-readiness-icon"></span><strong class="event-progress"></strong>
    </div>
    <ul>
      <li><span>Entradas</span><button type="button">Agregar entradas</button></li>
      <li><span>Agregá un medio de cobro</span><button type="button">Ir a Billetera</button></li>
    </ul>
    <button class="event-retry" type="button" hidden>Reintentar verificar entradas</button>
  `;
  const progreso = elemento.querySelector(".event-progress");
  const marca = elemento.querySelector(".event-readiness-icon");
  const lista = elemento.querySelector("ul");
  const [filaEntradas, filaPago] = lista.children;
  filaEntradas.querySelector("button").addEventListener("click", gestionarEntradas);
  filaPago.querySelector("button").addEventListener("click", abrirBilletera);
  const retry = elemento.querySelector(".event-retry");
  retry.addEventListener("click", reintentar);

  function mostrarEstado(estado, texto) {
    elemento.dataset.estado = estado;
    marca.innerHTML = icono(estado === "listo" ? "listo" : "aviso");
    progreso.textContent = texto;
  }

  return {
    elemento,
    cargar() {
      mostrarEstado("cargando", "Verificando la venta…");
      lista.hidden = true;
      retry.hidden = true;
    },
    actualizar(entradas, pago) {
      const entradasSinVerificar = entradas === null;
      filaEntradas.hidden = entradas === true;
      filaEntradas.querySelector("span").textContent = entradasSinVerificar ? "Entradas sin verificar" : "Faltan entradas";
      filaEntradas.querySelector("button").hidden = entradas !== false;
      filaPago.hidden = pago === true;

      const listo = entradas === true && pago === true;
      mostrarEstado(listo ? "listo" : "pendiente", listo ? "Listo para vender" : "Prepará la venta");
      retry.hidden = !entradasSinVerificar;
      lista.hidden = listo;
    }
  };
}
