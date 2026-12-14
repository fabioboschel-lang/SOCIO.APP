import { comision, pesos } from "./comisiones.js";
import { resumen } from "./estadisticas.js";
import { liquidaciones } from "./liquidaciones.js";
import { formularioPerfil } from "./perfil.js";
import { cambiarEstado, panel } from "./servicioVendedores.js";
import { aviso, boton, cargar, enviar, estados, fecha, medir, metricas, nodo, pantalla } from "./vista.js";

function identidad(perfil, recargar, generar) {
  const editar = formularioPerfil(perfil, () => recargar("Cambios guardados."));
  const acciones = nodo("div", "vd-acciones");
  const seccion = nodo("section", "event-card",
    nodo("div", "vd-fila", nodo("h2", "", perfil.nombre), estados(perfil)),
    nodo("p", "vd-nota", "Predeterminada · " + comision(perfil.tipo, perfil.valor)),
    nodo("details", "", nodo("summary", "", "Editar nombre y comisión"), editar),
    acciones);

  function accion(texto, operacion, pregunta, resultado) {
    const formulario = nodo("form", "vd-grupo");
    enviar(formulario, texto, async () => {
      if (pregunta && !confirm(pregunta)) return;
      await cambiarEstado(perfil.id, operacion);
      if (formulario.isConnected) recargar(resultado);
    });
    acciones.append(formulario);
  }
  if (perfil.activo) {
    accion("Suspender", "suspender", "Se desactivan sus enlaces para nuevas compras. El historial y las compras iniciadas se conservan. ¿Querés suspender al vendedor?", "Vendedor suspendido.");
  } else {
    accion("Reactivar", "reactivar", null, "Vendedor reactivado.");
  }
  if (perfil.vinculado) {
    accion("Desvincular cuenta", "desvincular", "La cuenta perderá acceso al perfil y se invalidarán sus enlaces. Conservarás las ventas, los pagos y las asignaciones. ¿Querés desvincularla?", "Cuenta desvinculada.");
  } else if (perfil.activo) {
    acciones.append(boton("Regenerar invitación", () => {
      if (confirm("El código anterior dejará de funcionar. ¿Querés generar uno nuevo?")) generar();
    }));
    accion("Revocar invitación", "revocar", "¿Querés invalidar cualquier invitación pendiente?", "Invitaciones anteriores revocadas.");
  }
  return seccion;
}

function historialEventos(perfil) {
  const seccion = nodo("section", "event-card", nodo("h2", "", "Historial por evento"),
    nodo("p", "vd-nota", "Gestioná las asignaciones desde cada evento en Inicio."));
  if (!perfil.eventos.length) {
    seccion.append(nodo("p", "", "Todavía no tiene eventos asignados."));
    return seccion;
  }

  const movimientos = new Map();
  for (const movimiento of perfil.movimientos) {
    const id = String(movimiento.evento_id);
    if (!movimientos.has(id)) movimientos.set(id, []);
    movimientos.get(id).push(movimiento);
  }
  const titulares = new Map(perfil.periodos.map(p => [p.id, p.desde]));
  const eventos = nodo("ul", "vd-historial");
  for (const evento of perfil.eventos) {
    const estado = evento.asignado ? "Asignado" : "Desasignado";
    const origen = evento.modo === "heredar" ? "Del perfil" : "Del evento";
    const fila = nodo("li", "",
      nodo("div", "vd-fila", nodo("h3", "", evento.nombre), nodo("span", "vd-estado", estado)),
      nodo("p", "vd-nota", fecha(evento.fecha) + " · " + evento.estado),
      nodo("p", "", origen + " · " + comision(evento.tipo, evento.valor)),
      metricas([["Entradas netas", evento.entradas], ["Importe neto", pesos(evento.importe)],
        ["Comisión generada", evento.comision == null && evento.tipo === "ninguna"
          ? "Comisión no configurada" : pesos(evento.comision ?? 0)]]));

    const lista = nodo("ul", "vd-historial");
    const tipos = { venta: "Venta", devolucion: "Devolución", contracargo: "Contracargo" };
    for (const m of movimientos.get(String(evento.id)) ?? []) {
      const detalle = nodo("li", "",
        nodo("strong", "", `${tipos[m.tipo]} · ${fecha(m.fecha)}`),
        nodo("p", "", `${m.cantidad} entradas · ${pesos(m.importe)}`),
        nodo("p", "vd-nota", m.comision == null ? "Comisión no configurada"
          : `Comisión de ${comision(m.comision_tipo, m.comision_valor)} · ${pesos(m.comision)}`));
      if (titulares.size > 1) detalle.append(nodo("p", "vd-nota", "Cuenta vinculada desde " + fecha(titulares.get(m.titularidad))));
      lista.append(detalle);
    }
    const detalle = nodo("details", "", nodo("summary", "", "Ver detalle del evento"),
      metricas([["Ventas brutas", pesos(evento.bruto)], ["Devoluciones y contracargos", pesos(evento.devuelto)]]),
      lista.childElementCount ? lista : nodo("p", "vd-nota", "Sin movimientos."));
    fila.append(detalle);
    eventos.append(fila);
  }
  seccion.append(eventos);
  return seccion;
}

export function DetalleVendedor(app, { id, eventoId, mensaje }, navigate) {
  const volver = boton("Volver a Vendedores", () => navigate("vendedores", { eventoId }));
  const contenido = pantalla(app, "Administrar vendedor", volver);
  const recargar = texto => navigate("vendedor-detalle", { id, eventoId, mensaje: texto });
  medir("detail_view");
  void cargar(contenido, panel, ({ perfiles }) => {
    const perfil = perfiles.find(p => p.id === id);
    if (!perfil) {
      contenido.append(aviso("El perfil no está disponible.", "alert"));
      return;
    }
    if (mensaje) contenido.append(aviso(mensaje));
    contenido.append(
      identidad(perfil, recargar, () => navigate("vendedor-invitar", { id, eventoId })),
      resumen([perfil], perfil.eventos, true), liquidaciones(perfil, recargar), historialEventos(perfil));
  });
}
