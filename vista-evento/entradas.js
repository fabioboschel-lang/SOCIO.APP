const formato = new Intl.NumberFormat("es-AR", {
  style: "currency", currency: "ARS", minimumFractionDigits: 0, maximumFractionDigits: 2
});

export const formatearImporte = (valor) => formato.format(valor);

function leerSeleccion(clave) {
  try {
    return JSON.parse(sessionStorage.getItem(clave)) ?? {};
  } catch {
    return {};
  }
}

export function guardarSeleccion(clave, cantidades) {
  try {
    const entradas = Object.fromEntries(
      Array.from(cantidades, ([id, { cantidad }]) => [id, { cantidad }])
    );
    if (cantidades.size) sessionStorage.setItem(clave, JSON.stringify(entradas));
    else sessionStorage.removeItem(clave);
  } catch {
    // La compra también funciona en memoria cuando el navegador bloquea el almacenamiento.
  }
}

export function mostrarTickets(container, eventId, tickets, { persistir = true } = {}) {
  const clave = `passflow:entradas:${eventId}`;
  const anteriores = persistir ? leerSeleccion(clave) : {};
  const cantidades = new Map();
  const reiniciarFilas = [];
  const estado = container.querySelector("#bdcEstado");
  const comprar = container.querySelector("#comprarBtn");
  const filas = container.querySelector("#bdcTickets");
  const total = container.querySelector("#bdcTotal");
  const enlace = container.querySelector(".ir-a-entradas");
  const opciones = (tickets ?? []).filter((ticket) => (
    ticket.id != null && typeof ticket.nombre === "string" && ticket.nombre.trim()
    && ticket.precio != null && ticket.precio !== ""
    && Number.isFinite(Number(ticket.precio)) && Number(ticket.precio) >= 0
    && (ticket.limite == null || Number(ticket.limite) > 0)
  ));

  const nombres = new Map();
  const normalizarNombre = (nombre) => nombre.trim().toLocaleLowerCase("es");
  for (const ticket of opciones) {
    const nombre = normalizarNombre(ticket.nombre);
    nombres.set(nombre, (nombres.get(nombre) ?? 0) + 1);
  }
  // La API de pago identifica cada categoría por nombre.
  const disponibles = opciones.filter(({ nombre }) => nombres.get(normalizarNombre(nombre)) === 1);
  const aviso = tickets === null
    ? "No pudimos cargar las entradas. Recargá la página para volver a intentar."
    : opciones.length !== disponibles.length
      ? "Algunas entradas tienen categorías repetidas. Consultá con la organización."
      : disponibles.length ? "" : "Todavía no hay entradas disponibles.";

  enlace.hidden = !disponibles.length;
  total.parentElement.hidden = !disponibles.length;
  comprar.hidden = !disponibles.length;
  const actualizar = () => {
    comprar.disabled = !cantidades.size || comprar.hasAttribute("aria-busy");
    estado.textContent = aviso;
    let suma = 0;
    for (const { valor, cantidad } of cantidades.values()) suma += valor * cantidad;
    total.value = formatearImporte(suma);
    if (persistir) guardarSeleccion(clave, cantidades);
  };

  for (const ticket of disponibles) {
    const { id, nombre } = ticket;
    const valor = Number(ticket.precio);
    const limite = ticket.limite == null ? Number.MAX_SAFE_INTEGER : Math.floor(Number(ticket.limite));
    const fila = document.createElement("div");
    fila.className = "bdc-ticket";
    fila.innerHTML = `
      <div class="bdc-columna-tipo"></div>
      <div class="bdc-columna-valor"></div>
      <div class="bdc-columna-cantidad">
        <button class="bdc-cantidad-menos" type="button">−</button>
        <span class="bdc-cantidad-numero" aria-live="polite"></span>
        <button class="bdc-cantidad-mas" type="button">+</button>
      </div>
    `;
    fila.querySelector(".bdc-columna-tipo").textContent = nombre;
    fila.querySelector(".bdc-columna-valor").textContent = formatearImporte(valor);

    const menos = fila.querySelector(".bdc-cantidad-menos");
    const mas = fila.querySelector(".bdc-cantidad-mas");
    const numero = fila.querySelector(".bdc-cantidad-numero");
    menos.setAttribute("aria-label", `Quitar una entrada de ${nombre}`);
    mas.setAttribute("aria-label", `Agregar una entrada de ${nombre}`);

    const anterior = anteriores[id];
    const cantidadValida = Number.isSafeInteger(anterior?.cantidad) && anterior.cantidad > 0;
    let cantidad = cantidadValida ? Math.min(anterior.cantidad, limite) : 0;
    const cambiarCantidad = (valorNuevo) => {
      cantidad = valorNuevo;
      if (cantidad) cantidades.set(String(id), { tipo: nombre, valor, cantidad });
      else cantidades.delete(String(id));
      numero.textContent = cantidad;
      menos.disabled = cantidad === 0;
      mas.disabled = cantidad >= limite;
    };

    menos.addEventListener("click", () => {
      cambiarCantidad(Math.max(0, cantidad - 1));
      actualizar();
    });
    mas.addEventListener("click", () => {
      cambiarCantidad(Math.min(limite, cantidad + 1));
      actualizar();
    });
    cambiarCantidad(cantidad);
    reiniciarFilas.push(() => cambiarCantidad(0));
    filas.append(fila);
  }

  if (tickets !== null) actualizar();
  else estado.textContent = aviso;
  return {
    clave,
    cantidades,
    limpiar() {
      reiniciarFilas.forEach((reiniciar) => reiniciar());
      actualizar();
    }
  };
}
