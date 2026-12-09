import { registrarEvento } from "../analytics.js";
import { obtenerUsuarioLocal } from "../socioID.js";
import { supabase } from "../supabase.js";
import { plantillas, resolverApariencia, serializarApariencia } from "../vista-evento/apariencia.js";
import { consultarApariencia } from "../vista-evento/sociostyle.js";
import { edicionHTML, visualizacionHTML } from "./edicion.js";
import { obtenerEvento } from "./eventosDB.js";

const urlVistaPrevia = new URL("./vista-previa.html", import.meta.url);
const eventosAnalytics = { fondo: "color_changed", acento: "color_changed", fuente: "font_changed", planilla: "layout_changed" };

async function obtenerTickets(eventId) {
  try {
    const { data, error } = await supabase
      .from("ticketsdate")
      .select("id, nombre, precio, limite")
      .eq("eventid", eventId)
      .order("orden", { ascending: true })
      .order("id", { ascending: true });
    return error ? null : (data ?? []);
  } catch {
    return null;
  }
}

export function m2m(app, eventId, navigate) {
  const socioId = obtenerUsuarioLocal();
  const controller = new AbortController();
  const { signal } = controller;
  const analytics = nombre => void registrarEvento(nombre, { interfaz: "editor" });

  app.innerHTML = `
    <main class="m2m-editor">
      <header class="m2m-barra">
        <button type="button" id="m2m-back">← Mis eventos</button>
        <a id="m2m-publico" target="_blank" rel="noopener" hidden>Abrir evento publicado</a>
      </header>
      <nav class="m2m-tabs" aria-label="Vista del editor">
        <button type="button" data-vista="editar" aria-controls="edicionContainer" aria-pressed="true">Editar</button>
        <button type="button" data-vista="previa" aria-controls="visualizacionContainer" aria-pressed="false">Vista previa</button>
      </nav>
      <div class="m2m-workspace">
        ${edicionHTML}
        ${visualizacionHTML}
      </div>
    </main>
  `;

  const screen = app.querySelector(".m2m-editor");
  const form = screen.querySelector("#m2m-form");
  const guardar = screen.querySelector("#guardarEdicion");
  const restaurar = screen.querySelector("#restaurarEdicion");
  const reintentar = screen.querySelector("#m2m-reintentar");
  const estado = screen.querySelector("#m2m-save-status");
  const marco = screen.querySelector(".m2m-marco");

  let evento;
  let tickets;
  let estilo;
  let admiteOpciones;
  let borrador;
  let guardada;
  let frame;
  let lista = false;
  let guardando = false;
  let confirmarAlta = false;

  function publicar(tipo, datos) {
    frame?.contentWindow?.postMessage({ tipo, ...datos }, location.origin);
  }

  function hayCambios() {
    return Object.keys(borrador).some(campo => borrador[campo] !== guardada[campo]);
  }

  function actualizar() {
    for (const [campo, valor] of Object.entries(borrador)) form.elements[campo].value = valor;
    for (const campo of ["fondo", "acento"]) {
      screen.querySelector(`#m2m-codigo-${campo}`).value = borrador[campo].toUpperCase();
    }
    const deshabilitado = guardando || confirmarAlta || !hayCambios();
    for (const campo of form.querySelectorAll("fieldset")) campo.disabled = confirmarAlta && !guardando;
    guardar.disabled = deshabilitado;
    restaurar.disabled = deshabilitado;
    if (lista) publicar("apariencia", { config: borrador });
  }

  window.addEventListener("message", ({ origin, source, data }) => {
    if (origin === location.origin && source === frame?.contentWindow && data?.tipo === "previa-lista") {
      lista = true;
      publicar("evento", { evento, tickets, config: borrador });
    }
  }, { signal });

  async function cargar() {
    reintentar.hidden = true;
    estado.textContent = "Cargando configuración…";
    try {
      evento = socioId ? await obtenerEvento(socioId, eventId) : null;
      if (signal.aborted) return;
      if (!evento) throw new Error("No se pudo abrir este evento.");
      [{ estilo, admiteOpciones }, tickets] = await Promise.all([
        consultarApariencia(supabase, evento.id, socioId),
        obtenerTickets(evento.id)
      ]);
      if (signal.aborted) return;

      screen.querySelector("#m2m-nombre").textContent = evento.nombre || "Evento";
      const enlace = screen.querySelector("#m2m-publico");
      enlace.href = "https://fabioboschel-lang.github.io/eventos/#/evento/" + encodeURIComponent(evento.id);
      enlace.hidden = false;
      screen.querySelector("#m2m-compatibilidad").hidden = admiteOpciones;
      for (const control of form.querySelectorAll("[data-ampliado]")) control.disabled = !admiteOpciones;

      if (evento.imagen) {
        for (const imagen of form.querySelectorAll(".m2m-mini img")) {
          imagen.parentElement.hidden = false;
          imagen.addEventListener("error", () => { imagen.parentElement.hidden = true; }, { once: true });
          imagen.src = evento.imagen;
        }
      }

      guardada = resolverApariencia(estilo);
      borrador = { ...guardada };
      frame = document.createElement("iframe");
      frame.title = "Página del evento";
      frame.src = urlVistaPrevia.href;
      marco.append(frame);
      estado.textContent = "Cambios guardados";
      actualizar();
    } catch (error) {
      if (signal.aborted) return;
      console.error("Error al cargar el editor:", error);
      estado.textContent = "No pudimos cargar el evento y su configuración.";
      reintentar.hidden = false;
    }
  }

  form.addEventListener("input", ({ target }) => {
    if (!borrador || (confirmarAlta && !guardando) || !Object.hasOwn(borrador, target.name)) return;
    const { name, value } = target;
    borrador[name] = value;
    if (name === "planilla") {
      borrador.fondo = plantillas[value].fondo;
      borrador.acento = plantillas[value].acento;
    }
    actualizar();
    estado.textContent = hayCambios() ? "Cambios sin guardar" : "Cambios guardados";
    if (Object.hasOwn(eventosAnalytics, name)) analytics(eventosAnalytics[name]);
  }, { signal });

  restaurar.addEventListener("click", () => {
    borrador = { ...guardada };
    actualizar();
    estado.textContent = "Se restauró la apariencia guardada.";
  }, { signal });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (guardar.disabled) return;
    analytics("save_click");
    const pendiente = { ...borrador };
    const cambios = serializarApariencia(pendiente, admiteOpciones);
    guardando = true;
    actualizar();
    estado.textContent = "Guardando…";
    confirmarAlta = !estilo;

    try {
      const query = supabase.from("sociostyle");
      const write = estilo
        ? query.update(cambios).eq("eventid", evento.id).eq("socioid", socioId)
        : query.insert({ ...cambios, eventid: evento.id, socioid: socioId });
      const { data, error, status } = await write.select("eventid, socioid").maybeSingle();
      if (error && status >= 400 && status < 500 && status !== 408) confirmarAlta = false;
      if (error || !data) throw error ?? new Error("No se confirmó el guardado.");
      confirmarAlta = false;
      estilo = { ...estilo, ...cambios };
      if (signal.aborted) return;
      if (!Object.keys(pendiente).some(campo => pendiente[campo] !== borrador[campo])) {
        borrador = resolverApariencia(estilo);
      }
      guardada = resolverApariencia(estilo);
      estado.textContent = hayCambios() ? "Cambios sin guardar" : "Personalización guardada.";
      analytics("saved");
    } catch (error) {
      if (signal.aborted) return;
      console.error("Error guardando la apariencia:", error);
      estado.textContent = confirmarAlta
        ? "No pudimos confirmar el guardado. Volvé a abrir el editor para verificarlo."
        : "No pudimos guardar la apariencia. Volvé a intentar.";
    } finally {
      guardando = false;
      if (!signal.aborted) actualizar();
    }
  }, { signal });

  screen.querySelector("#m2m-back").addEventListener("click", () => {
    analytics("back_click");
    navigate("home");
  }, { signal });
  reintentar.addEventListener("click", cargar, { signal });

  const vistas = screen.querySelectorAll("[data-vista]");
  for (const boton of vistas) {
    boton.addEventListener("click", () => {
      const previa = boton.dataset.vista === "previa";
      screen.classList.toggle("m2m-mostrar-previa", previa);
      for (const otro of vistas) otro.setAttribute("aria-pressed", String(otro === boton));
      window.scrollTo(0, 0);
      analytics(previa ? "preview_open" : "edit_open");
    }, { signal });
  }

  const modos = screen.querySelectorAll("[data-modo]");
  for (const boton of modos) {
    boton.addEventListener("click", () => {
      for (const otro of modos) otro.setAttribute("aria-pressed", String(otro === boton));
      marco.classList.toggle("m2m-marco-movil", boton.dataset.modo === "movil");
      analytics("preview_open");
    }, { signal });
  }

  analytics("view");
  void cargar();
  return () => controller.abort();
}
