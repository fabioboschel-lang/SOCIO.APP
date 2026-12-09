import { mostrarTickets } from "../vista-evento/entradas.js";
import { aplicarApariencia, cargarDatos, vistaEventoHTML } from "../vista-evento/vista.js";

const pagina = document.querySelector(".evento-pagina");
let contenedor;

window.addEventListener("message", ({ origin, source, data }) => {
  if (origin !== location.origin || source !== window.parent) return;
  if (data?.tipo === "evento") {
    pagina.innerHTML = vistaEventoHTML();
    contenedor = pagina.querySelector(".evento-container");
    cargarDatos(contenedor, data.evento);
    aplicarApariencia(contenedor, data.config);
    mostrarTickets(contenedor, data.evento.id, data.tickets, { persistir: false });

    contenedor.querySelector("#comprarBtn").addEventListener("click", () => {
      contenedor.querySelector("#bdcEstado").textContent = "Estás en la vista previa del editor.";
    });
    contenedor.hidden = false;
  } else if (data?.tipo === "apariencia" && contenedor) {
    aplicarApariencia(contenedor, data.config);
  }
});

window.parent.postMessage({ tipo: "previa-lista" }, location.origin);
