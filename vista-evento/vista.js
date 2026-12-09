import { colorSuperficie, tinta } from "./apariencia.js";

export function vistaEventoHTML(autenticacion = "") {
  return `
    <section id="eventoContainer" class="evento-container" hidden>
      <div class="marca-evento"><span class="icono-pase" aria-hidden="true"></span>PassFlow</div>
      <header class="portada-evento">
        <div class="evento-image-container" hidden>
          <img id="eventoImagen" class="evento-image" alt="" decoding="async">
        </div>
        <div class="datos-portada">
          <h1 id="eventoNombre" class="evento-name"></h1>
          <div class="fecha-y-lugar">
            <time id="eventoFecha" class="evento-data"></time>
            <div id="eventoUbicacion" class="evento-data" hidden></div>
          </div>
        </div>
      </header>
      <div class="contenido-evento">
        <section id="bdc" class="bdc" aria-labelledby="bdcTitulo">
          <h2 id="bdcTitulo">Entradas</h2>
          <div id="bdcTickets" class="bdc-tickets"></div>
          <p id="bdcEstado" class="bdc-estado" role="status"></p>
          <div class="resumen-entradas" hidden>
            <span id="bdcTotalEtiqueta">Total</span>
            <output id="bdcTotal" aria-labelledby="bdcTotalEtiqueta"></output>
          </div>
          <button id="comprarBtn" class="evento-buy-btn" type="button" disabled>
            <span class="compra-escritorio">Comprar entradas</span>
            <span class="compra-movil">Comprar entradas</span>
          </button>
          ${autenticacion}
        </section>
        <section class="info-evento" hidden>
          <h2>Sobre el evento</h2>
          <p id="eventoDescripcion" class="evento-description"></p>
        </section>
      </div>
    </section>
  `;
}

export function mostrarDescripcion(container, texto) {
  const descripcion = container.querySelector("#eventoDescripcion");
  descripcion.textContent = texto || "";
  descripcion.parentElement.hidden = !descripcion.textContent.trim();
  return descripcion.parentElement;
}

export function cargarDatos(container, evento) {
  const imagen = container.querySelector("#eventoImagen");
  if (evento.imagen) {
    imagen.parentElement.hidden = false;
    imagen.addEventListener("error", () => { imagen.parentElement.hidden = true; }, { once: true });
    imagen.src = evento.imagen;
  }

  container.querySelector("#eventoNombre").textContent = evento.nombre || "Evento";
  mostrarDescripcion(container, evento.descripcion);

  const ubicacion = container.querySelector("#eventoUbicacion");
  ubicacion.textContent = evento.ubicacion || "";
  ubicacion.hidden = !ubicacion.textContent.trim();

  const fecha = new Date(evento.fecha);
  const fechaElemento = container.querySelector("#eventoFecha");
  if (evento.fecha && Number.isFinite(fecha.getTime())) {
    const dia = fecha.toLocaleDateString("es-AR", { dateStyle: "full" });
    const hora = fecha.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    fechaElemento.dateTime = fecha.toISOString();
    fechaElemento.textContent = `${dia} · ${hora} h`;
  } else {
    fechaElemento.textContent = "Fecha a confirmar";
  }
}

export function aplicarApariencia(container, config) {
  const { planilla, fondo, acento, fuente, encuadre, boton } = config;
  const contraste = tinta(fondo);
  const superficie = colorSuperficie(fondo, contraste);
  container.dataset.planilla = planilla;
  const pagina = container.parentElement;
  pagina.style.setProperty("--movil-fondo", fondo);
  pagina.style.setProperty("--movil-tinta", contraste);
  container.style.setProperty("--movil-superficie", superficie);
  container.style.setProperty("--movil-tinta-panel", tinta(superficie));
  container.style.setProperty("--movil-acento", acento);
  container.style.setProperty("--movil-tinta-acento", tinta(acento));
  const posicion = encuadre === "top" || encuadre === "bottom" ? `center ${encuadre}` : `${encuadre} center`;
  container.style.setProperty("--movil-encuadre", posicion);
  if (fuente === "auto") {
    container.style.removeProperty("--movil-fuente");
  } else {
    const familia = fuente === "Courier New" ? "monospace" :
      ["Garamond", "Georgia", "Times New Roman"].includes(fuente) ? "serif" : "sans-serif";
    container.style.setProperty("--movil-fuente", `"${fuente}", ${familia}`);
  }
  container.querySelector(".compra-movil").textContent = boton;
}
