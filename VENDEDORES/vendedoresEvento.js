import { configurarComision, pesos } from "./comisiones.js";
import { asignar, panel } from "./servicioVendedores.js";
import { aviso, boton, cargar, enviar, estados, fecha, medir, nodo, pantalla } from "./vista.js";

function fila(perfil, evento) {
  const anterior = perfil.eventos.find(e => String(e.id) === String(evento.id));
  const seleccionar = nodo("input");
  seleccionar.type = "checkbox";
  seleccionar.checked = !!anterior?.asignado;
  const comision = configurarComision(perfil, anterior ?? null);
  const opciones = nodo("fieldset", "vd-grupo",
    nodo("legend", "", "Comisión para " + perfil.nombre), comision.grupo);
  const tarjeta = nodo("section", "event-card",
    nodo("div", "vd-fila", nodo("label", "vd-seleccion", seleccionar, perfil.nombre), estados(perfil)));
  if (anterior?.ventas) {
    tarjeta.append(nodo("p", "vd-nota", `${anterior.entradas} entradas vendidas · ${pesos(anterior.bruto)} en ventas generadas`));
  }
  tarjeta.append(opciones);
  function actualizar() {
    opciones.hidden = opciones.disabled = !seleccionar.checked;
  }
  seleccionar.addEventListener("change", actualizar);
  actualizar();
  return {
    tarjeta,
    tieneVentasAlQuitar: () => anterior?.asignado && anterior.ventas > 0 && !seleccionar.checked,
    cambioComision: () => {
      const { tipo, valor } = comision.leer();
      return seleccionar.checked && (tipo !== (anterior?.modo ?? "heredar") ||
        String(valor) !== String(anterior?.excepcion ?? null));
    },
    obtener: () => {
      if (!seleccionar.checked) return null;
      const { tipo, valor } = comision.leer();
      return { id: perfil.id, modo: tipo, excepcion: valor };
    }
  };
}

export function VendedoresEvento(app, { eventoId }, navigate) {
  const contenido = pantalla(app, "Vendedores del evento", boton("Volver a Inicio", () => navigate("home")));
  void cargar(contenido, panel, ({ perfiles, eventos }) => {
    const evento = eventos.find(e => String(e.id) === String(eventoId));
    if (!evento) {
      contenido.append(aviso("No pudimos encontrar este evento.", "alert"));
      return;
    }
    contenido.append(nodo("section", "event-card", nodo("h2", "", evento.nombre),
      nodo("p", "vd-nota", fecha(evento.fecha) + " · " + evento.estado)));
    if (!perfiles.length) {
      contenido.append(nodo("section", "event-card",
        nodo("p", "", "Primero creá un perfil. Después podés asignarlo a este y otros eventos."),
        boton("Crear un vendedor", () => {
          medir("add_click");
          navigate("vendedor-invitar", { eventoId });
        }, "vd-principal")));
      return;
    }

    const filas = perfiles.map(perfil => fila(perfil, evento));
    const formulario = nodo("form", "vd-grupo",
      nodo("p", "vd-nota", "Elegí quién vende en este evento. Los vendedores pendientes o suspendidos podrán vender una vez que estén vinculados y activos. Los cambios de comisión aplican solo a nuevas compras."),
      nodo("p", "vd-nota", "Las entradas vendidas excluyen las totalmente revertidas. Las ventas generadas se muestran antes de devoluciones, contracargos y comisiones."),
      ...filas.map(f => f.tarjeta));
    enviar(formulario, "Guardar vendedores", async () => {
      if (filas.some(f => f.tieneVentasAlQuitar()) &&
          !confirm("Estás quitando vendedores con ventas. Se desactivarán sus enlaces para este evento y se conservará el historial. ¿Querés continuar?")) return;
      const seleccion = filas.map(f => f.obtener()).filter(Boolean);
      const cambio = filas.some(f => f.cambioComision());
      await asignar(eventoId, seleccion);
      medir("assignment_saved");
      if (cambio) medir("commission_configured");
      if (formulario.isConnected) navigate("home");
    });
    contenido.append(formulario);
  });
}
