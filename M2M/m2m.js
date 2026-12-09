import { registrarEvento } from "../analytics.js";
import { obtenerUsuarioLocal } from "../socioID.js";
import { supabase } from "../supabase.js";
import { plantillas, resolverApariencia, serializarApariencia } from "../vista-evento/apariencia.js";
import { consultarApariencia } from "../vista-evento/sociostyle.js";
import { edicionHTML, maxDescripcion, visualizacionHTML } from "./edicion.js";
import { guardarDescripcion, guardarPortada, obtenerEvento } from "./eventosDB.js";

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
  const selectorPortada = screen.querySelector("#m2m-portada");
  const notaPortada = screen.querySelector("#m2m-portada-nota");
  const miniatura = screen.querySelector("#m2m-portada-mini");
  const miniaturas = [miniatura, ...form.querySelectorAll(".m2m-mini img")];
  const ayudaPortada = notaPortada.textContent;

  let evento;
  let tickets;
  let estilo;
  let admiteOpciones;
  let borrador;
  let guardada;
  let frame;
  let lista = false;
  let editandoDescripcion = false;
  let guardando = false;
  let confirmarAlta = false;
  let portada;

  function publicar(tipo, datos) {
    frame?.contentWindow?.postMessage({ tipo, ...datos }, location.origin);
  }

  function hayCambios() {
    return !!portada || Object.keys(borrador).some(campo => borrador[campo] !== guardada[campo]);
  }

  function limpiarPortada() {
    if (portada) URL.revokeObjectURL(portada.vistaPrevia);
    portada = null;
  }

  function mostrarPortada() {
    const url = portada?.vistaPrevia ?? evento.imagen ?? "";
    for (const imagen of miniaturas) {
      if ((imagen.getAttribute("src") ?? "") === url) continue;
      const marcoImagen = imagen === miniatura ? imagen : imagen.parentElement;
      marcoImagen.hidden = !url;
      if (url) imagen.src = url;
      else imagen.removeAttribute("src");
    }
    if (lista) publicar("portada", { url });
  }

  for (const imagen of miniaturas) {
    imagen.addEventListener("error", () => {
      const marcoImagen = imagen === miniatura ? imagen : imagen.parentElement;
      marcoImagen.hidden = true;
    }, { signal });
  }

  function actualizar() {
    for (const [campo, valor] of Object.entries(borrador)) {
      if (form.elements[campo].value !== valor) form.elements[campo].value = valor;
    }
    screen.querySelector("#m2m-descripcion-longitud").textContent =
      `${borrador.descripcion.length} / ${maxDescripcion}`;
    form.elements.descripcion.setCustomValidity(
      borrador.descripcion !== guardada.descripcion && borrador.descripcion.length > maxDescripcion
        ? `La descripción admite hasta ${maxDescripcion} caracteres.`
        : ""
    );
    for (const campo of ["fondo", "acento"]) {
      screen.querySelector(`#m2m-codigo-${campo}`).value = borrador[campo].toUpperCase();
    }
    const deshabilitado = guardando || confirmarAlta || !hayCambios();
    for (const campo of form.querySelectorAll("fieldset")) campo.disabled = confirmarAlta && !guardando;
    guardar.disabled = deshabilitado;
    restaurar.disabled = deshabilitado;
    selectorPortada.disabled = guardando;
    if (lista) publicar("apariencia", { config: borrador, verDescripcion: editandoDescripcion });
  }

  window.addEventListener("message", ({ origin, source, data }) => {
    if (origin === location.origin && source === frame?.contentWindow && data?.tipo === "previa-lista") {
      lista = true;
      publicar("evento", { evento: { ...evento, imagen: null, descripcion: borrador.descripcion }, tickets, config: borrador });
      mostrarPortada();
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
      screen.querySelector("#m2m-compatibilidad").hidden = admiteOpciones;
      for (const control of form.querySelectorAll("[data-ampliado]")) control.disabled = !admiteOpciones;

      mostrarPortada();

      guardada = { ...resolverApariencia(estilo), descripcion: evento.descripcion ?? "" };
      borrador = { ...guardada };
      frame = document.createElement("iframe");
      frame.title = "Página móvil del evento";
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
    editandoDescripcion = name === "descripcion";
    if (name === "planilla") {
      borrador.fondo = plantillas[value].fondo;
      borrador.acento = plantillas[value].acento;
    }
    actualizar();
    estado.textContent = hayCambios() ? "Cambios sin guardar" : "Cambios guardados";
    if (Object.hasOwn(eventosAnalytics, name)) analytics(eventosAnalytics[name]);
  }, { signal });

  selectorPortada.addEventListener("change", () => {
    const archivo = selectorPortada.files[0];
    selectorPortada.value = "";
    if (!archivo || guardando || confirmarAlta) return;
    if (!archivo.type.startsWith("image/")) {
      notaPortada.textContent = "El archivo debe ser una imagen.";
      return;
    }
    if (archivo.size > 10 * 1024 * 1024) {
      notaPortada.textContent = "La imagen no puede superar los 10 MB.";
      return;
    }

    limpiarPortada();
    portada = { archivo, vistaPrevia: URL.createObjectURL(archivo) };
    notaPortada.textContent = `${archivo.name} · Sin guardar`;
    estado.textContent = "Cambios sin guardar";
    mostrarPortada();
    actualizar();
  }, { signal });

  restaurar.addEventListener("click", () => {
    borrador = { ...guardada };
    limpiarPortada();
    notaPortada.textContent = ayudaPortada;
    mostrarPortada();
    actualizar();
    estado.textContent = "Se restauraron los cambios guardados.";
  }, { signal });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (guardar.disabled) return;
    analytics("save_click");
    const pendiente = { ...borrador };
    const cambiaPortada = !!portada;
    const cambiaDescripcion = pendiente.descripcion !== guardada.descripcion;
    const cambiaApariencia = Object.keys(pendiente).some(campo =>
      campo !== "descripcion" && pendiente[campo] !== guardada[campo]
    );
    guardando = true;
    actualizar();
    estado.textContent = "Guardando…";
    let paso = "descripcion";

    try {
      if (cambiaDescripcion) {
        const descripcion = pendiente.descripcion.trim();
        await guardarDescripcion(evento.id, socioId, descripcion);
        guardada.descripcion = descripcion;
        if (borrador.descripcion === pendiente.descripcion) borrador.descripcion = descripcion;
      }

      if (cambiaApariencia) {
        paso = "apariencia";
        const cambios = serializarApariencia(pendiente, admiteOpciones);
        confirmarAlta = !estilo;
        const query = supabase.from("sociostyle");
        const write = estilo
          ? query.update(cambios).eq("eventid", evento.id).eq("socioid", socioId)
          : query.insert({ ...cambios, eventid: evento.id, socioid: socioId });
        const { data, error, status } = await write.select("eventid, socioid").maybeSingle();
        if (error && status >= 400 && status < 500 && status !== 408) confirmarAlta = false;
        if (error || !data) throw error ?? new Error("No se confirmó el guardado.");
        confirmarAlta = false;
        estilo = { ...estilo, ...cambios };
        const apariencia = resolverApariencia(estilo);
        for (const [campo, valor] of Object.entries(apariencia)) {
          guardada[campo] = valor;
          if (borrador[campo] === pendiente[campo]) borrador[campo] = valor;
        }
      }

      if (cambiaPortada) {
        paso = "portada";
        evento.imagen = await guardarPortada(evento.id, socioId, portada);
        limpiarPortada();
        if (!signal.aborted) {
          notaPortada.textContent = ayudaPortada;
          mostrarPortada();
        }
      }

      if (signal.aborted) return;
      estado.textContent = hayCambios() ? "Cambios sin guardar" :
        cambiaApariencia ? "Personalización guardada." :
          cambiaPortada ? "Portada guardada." : "Descripción guardada.";
      analytics("saved");
    } catch (error) {
      if (signal.aborted) return;
      console.error("Error al guardar la edición del evento:", error);
      const aviso = paso === "portada" ? "No pudimos guardar la portada. Volvé a intentar." :
        paso === "descripcion" ? "No pudimos guardar la descripción. Volvé a intentar." :
        confirmarAlta ? "No pudimos confirmar la apariencia. Volvé a abrir el editor para verificarla." :
          "No pudimos guardar la apariencia. Volvé a intentar.";
      if (paso === "portada" && (cambiaDescripcion || cambiaApariencia)) {
        estado.textContent = "Los otros cambios quedaron guardados. " + aviso;
      } else {
        estado.textContent = paso === "apariencia" && cambiaDescripcion ? "Descripción guardada. " + aviso : aviso;
      }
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
      if (previa && lista) publicar("apariencia", { config: borrador, verDescripcion: editandoDescripcion });
      analytics(previa ? "preview_open" : "edit_open");
    }, { signal });
  }

  analytics("view");
  void cargar();
  return () => {
    controller.abort();
    if (portada) URL.revokeObjectURL(portada.vistaPrevia);
  };
}
