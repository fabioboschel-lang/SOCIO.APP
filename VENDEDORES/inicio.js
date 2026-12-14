import { pesos } from "./comisiones.js";
import { resumenInicio } from "./servicioVendedores.js";

export function bloqueVendedores(eventoId, navigate) {
  const bloque = document.createElement("section");
  bloque.className = "event-vendedores";
  bloque.innerHTML = `
    <div>
      <h3>Vendedores</h3>
      <p role="status">Cargando…</p>
    </div>
    <button type="button" class="event-copy-button">Gestionar vendedores</button>`;
  bloque.querySelector("button").addEventListener("click", () =>
    navigate("vendedores-evento", { eventoId }));
  return bloque;
}

export async function actualizarVendedores(bloques) {
  let resumen;
  try {
    const datos = await resumenInicio();
    resumen = new Map(datos.map(e => [String(e.id), e]));
  } catch {
    // Los enlaces normales, la edición y el verificador de ventas siguen disponibles.
    for (const bloque of bloques.values()) {
      bloque.querySelector("p").textContent = "No se pudo cargar el resumen.";
    }
    return;
  }
  for (const [id, bloque] of bloques) {
    if (!bloque.isConnected) return;
    const evento = resumen.get(id);
    const texto = evento?.asignados
      ? `${evento.activos} activos de ${evento.asignados} asignados` : "Sin vendedores asignados";
    bloque.querySelector("p").textContent = texto + (evento?.ventas
      ? ` · ${evento.entradas} entradas netas · ${pesos(evento.importe)}` : "");
    bloque.querySelector("button").textContent = evento?.asignados ? "Gestionar vendedores" : "Añadir vendedores";
  }
}
