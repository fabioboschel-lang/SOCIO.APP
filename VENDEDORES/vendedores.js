import { moneda } from "./comisiones.js";
import { resumen, totales } from "./estadisticas.js";
import { nombrarOrganizador, panel } from "./servicioVendedores.js";
import { aviso, boton, cargar, enviar, estados, fecha, medir, metricas, nodo, nombreRequerido, pantalla } from "./vista.js";

function introduccion() {
  const pasos = nodo("ol", "vd-pasos");
  for (const [texto, dibujo] of [
    ["Invitá personas", "M2 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M9 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M16 8h6m-3-3v6"],
    ["Asignales eventos", "M4 5h16v15H4ZM8 3v4m8-4v4M4 10h16M9 15l2 2 4-4"],
    ["Controlá sus ventas", "M4 4v16h16M8 16v-3m5 3V9m5 7V5"]
  ]) {
    const paso = nodo("li");
    paso.innerHTML = `<svg viewBox="0 0 24 24" width="42" height="42" fill="none" stroke="currentColor"
      stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${dibujo}"/></svg>`;
    paso.append(texto);
    pasos.append(paso);
  }
  return nodo("div", "vd-grupo",
    nodo("h2", "", "Hacé que otras personas vendan por vos"),
    nodo("p", "", "Invitá a personas a vender entradas para tus eventos. Cada vendedor tendrá su propio enlace y vas a poder ver cuántas entradas vende y cuánto dinero genera."),
    pasos, nodo("p", "vd-nota", "Si querés, definí una comisión por entrada. Passflow calcula cuánto corresponde pagar. Vos realizás los pagos por tu cuenta."));
}

function establecimiento(organizador) {
  const nombre = nombreRequerido(organizador);
  const ayuda = aviso("Este nombre aparece al vincular una cuenta y en el portal del vendedor.");
  const formulario = nodo("form", "vd-grupo",
    nodo("label", "", "Nombre del establecimiento", nombre), ayuda);
  enviar(formulario, "Guardar nombre", async () => {
    await nombrarOrganizador(nombre.value.trim());
    ayuda.textContent = "Nombre guardado.";
  });
  return nodo("details", "", nodo("summary", "", "Cómo te ven los vendedores"), formulario);
}

export function Vendedores(app, contexto = {}, navigate) {
  const volver = contexto.eventoId
    ? boton("Volver al evento", () => navigate("vendedores-evento", contexto)) : null;
  const contenido = pantalla(app, "Vendedores", volver);
  medir("view");
  void cargar(contenido, panel, ({ perfiles, eventos, organizador }) => {
    const crear = boton(perfiles.length ? "+ Añadir vendedor" : "+ Añadir mi primer vendedor", () => {
      medir("add_click");
      navigate("vendedor-invitar", contexto);
    }, "vd-principal");

    if (!perfiles.length) {
      contenido.append(nodo("section", "event-card", introduccion(), crear, establecimiento(organizador)));
      return;
    }

    const ayuda = nodo("details", "", nodo("summary", "", "Cómo funciona"), introduccion());
    const filtro = nodo("select");
    filtro.add(new Option("Todos los eventos", ""));
    for (const evento of eventos) filtro.add(new Option(`${evento.nombre} · ${fecha(evento.fecha)}`, evento.id));
    const buscar = nodo("input");
    buscar.type = "search";
    const cabecera = nodo("div");
    const lista = nodo("div", "events-container");
    contenido.append(nodo("section", "event-card",
      nodo("div", "vd-fila", crear, ayuda, establecimiento(organizador)),
      nodo("div", "vd-columnas", nodo("label", "", "Evento", filtro), nodo("label", "", "Buscar por nombre", buscar))),
      cabecera, lista);

    let seleccion;
    function filtrarEvento() {
      seleccion = perfiles;
      if (filtro.value) {
        seleccion = perfiles.map(perfil => ({
          ...perfil, eventos: perfil.eventos.filter(e => String(e.id) === filtro.value)
        })).filter(p => p.eventos.length);
      }
      cabecera.replaceChildren(resumen(seleccion, seleccion.flatMap(p => p.eventos), false, !!filtro.value));
      mostrarLista();
    }
    function mostrarLista() {
      const consulta = buscar.value.trim().toLocaleLowerCase("es");
      lista.replaceChildren();
      for (const perfil of seleccion) {
        if (!perfil.nombre.toLocaleLowerCase("es").includes(consulta)) continue;
        const total = totales(perfil.eventos);
        const administrar = boton("Administrar vendedor", () =>
          navigate("vendedor-detalle", { ...contexto, id: perfil.id }));
        lista.append(nodo("article", "event-card",
          nodo("div", "vd-fila", nodo("h2", "", perfil.nombre), estados(perfil)),
          metricas([["Eventos asignados", perfil.eventos.filter(e => e.asignado).length],
            ["Entradas netas", total.entradas], ["Importe atribuido neto", moneda(total.importe)]]),
          administrar));
      }
      if (!lista.childElementCount) lista.append(aviso("No hay vendedores con esos filtros."));
    }
    filtro.addEventListener("change", filtrarEvento);
    buscar.addEventListener("input", mostrarLista);
    filtrarEvento();
  });
}
