import { mostrarTickets } from "../vista-evento/entradas.js";
import { aplicarApariencia, cargarDatos, mostrarDescripcion, vistaEventoHTML } from "../vista-evento/vista.js";

const pagina = document.querySelector(".evento-pagina");
let contenedor;

window.addEventListener("message", ({ origin, source, data }) => {
  if (origin !== location.origin || source !== window.parent) return;
  if (data?.tipo === "evento") {
    pagina.innerHTML = vistaEventoHTML();
    contenedor = pagina.querySelector(".evento-container");
    cargarDatos(contenedor, data.evento);
    const portada = contenedor.querySelector("#eventoImagen");
    portada.addEventListener("error", () => { portada.parentElement.hidden = true; });
    aplicarApariencia(contenedor, data.config);
    mostrarTickets(contenedor, data.evento.id, data.tickets, { persistir: false });

    contenedor.querySelector("#comprarBtn").addEventListener("click", () => {
      contenedor.querySelector("#bdcEstado").textContent = "Estás en la vista previa del editor.";
    });
    contenedor.hidden = false;
  } else if (data?.tipo === "portada" && contenedor) {
    const portada = contenedor.querySelector("#eventoImagen");
    if ((portada.getAttribute("src") ?? "") === data.url) return;
    portada.parentElement.hidden = !data.url;
    if (data.url) portada.src = data.url;
    else portada.removeAttribute("src");
  } else if (data?.tipo === "apariencia" && contenedor) {
    const seccion = mostrarDescripcion(contenedor, data.config.descripcion);
    aplicarApariencia(contenedor, data.config);
    if (data.verDescripcion && !seccion.hidden && seccion.getBoundingClientRect().bottom > innerHeight) {
      seccion.scrollIntoView({ block: "end" });
    }
  }
});

window.parent.postMessage({ tipo: "previa-lista" }, location.origin);
