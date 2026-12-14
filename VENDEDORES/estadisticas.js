import { centavos, moneda, saldos } from "./comisiones.js";
import { metricas, nodo } from "./vista.js";

export function totales(eventos) {
  let entradas = 0, bruto = 0n, importe = 0n, devuelto = 0n, comision = 0n;
  for (const evento of eventos) {
    entradas += evento.entradas;
    bruto += centavos(evento.bruto);
    importe += centavos(evento.importe);
    devuelto += centavos(evento.devuelto);
    comision += centavos(evento.comision);
  }
  return { entradas, bruto, importe, devuelto, comision };
}

export function resumen(perfiles, eventos, individual = false, filtrado = false) {
  const total = totales(eventos);
  const ventas = individual
    ? [["Eventos asignados", eventos.filter(e => e.asignado).length],
       ["Eventos con ventas", eventos.filter(e => e.ventas).length]]
    : [["Vendedores activos", perfiles.filter(p => p.activo && (!filtrado || p.eventos.some(e => e.asignado))).length]];
  ventas.push(["Entradas netas", total.entradas], ["Ventas brutas", moneda(total.bruto)],
    ["Devoluciones y contracargos", moneda(total.devuelto)], ["Importe atribuido neto", moneda(total.importe)]);

  const seccion = nodo("section", "event-card vd-resumen",
    nodo("h2", "", individual ? "Rendimiento" : "Rendimiento del equipo"), metricas(ventas),
    nodo("p", "vd-nota", (filtrado ? "Evento seleccionado" : "Todos los eventos") +
      " · Compras confirmadas en ARS. Los importes netos descuentan devoluciones y contracargos, sin restar cargos de cobro."));

  if (eventos.some(e => e.comision != null || e.tipo !== "ninguna") ||
      perfiles.some(p => p.tipo !== "ninguna" || p.pagos.length)) {
    const comisiones = [["Comisiones generadas", moneda(total.comision)]];
    // Las liquidaciones corresponden a una titularidad completa, sin imputación por evento.
    if (!filtrado) {
      const { pendiente, pagado, ajuste } = saldos(perfiles.flatMap(p => p.periodos));
      comisiones.push(["Pagadas (registradas)", moneda(pagado)], ["Pendientes", moneda(pendiente)]);
      if (ajuste) comisiones.push(["Ajuste a tu favor", moneda(ajuste)]);
    } else {
      seccion.append(nodo("p", "vd-nota", "Consultá los pagos y pendientes en Todos los eventos."));
    }
    seccion.append(metricas(comisiones));
  }
  return seccion;
}
