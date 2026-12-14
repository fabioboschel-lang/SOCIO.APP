import { campoImporte, moneda, pesos, saldos } from "./comisiones.js";
import { registrarPago } from "./servicioVendedores.js";
import { enviar, fecha, nodo } from "./vista.js";

function hoy() {
  const ahora = new Date();
  return [ahora.getFullYear(), ahora.getMonth() + 1, ahora.getDate()]
    .map(n => String(n).padStart(2, "0")).join("-");
}

function periodoTitular(periodo) {
  const fin = periodo.hasta ? " hasta " + fecha(periodo.hasta) : " (cuenta actual)";
  return "Desde " + fecha(periodo.desde) + fin;
}

function nuevoPago(perfil, recargar) {
  const periodos = nodo("select");
  for (const periodo of perfil.periodos) {
    const { pendiente } = saldos([periodo]);
    if (pendiente > 0n) {
      periodos.add(new Option(`${periodoTitular(periodo)} · ${moneda(pendiente)} pendientes`, periodo.id));
    }
  }
  if (!periodos.length) return null;

  const importe = campoImporte("Importe (ARS)");
  const dia = nodo("input");
  dia.type = "date";
  dia.required = true;
  dia.max = dia.value = hoy();
  const nota = nodo("input");
  nota.maxLength = 200;
  const advertencia = "Registrá un pago que ya realizaste por fuera de Passflow. Esta acción no transfiere dinero.";
  const formulario = nodo("form", "vd-grupo",
    nodo("p", "", advertencia), nodo("label", "", "Período de vinculación", periodos),
    nodo("div", "vd-columnas", importe.elemento, nodo("label", "", "Fecha de pago", dia)),
    nodo("label", "", "Nota o referencia (opcional)", nota));
  const clave = crypto.randomUUID();
  enviar(formulario, "Confirmar registro", async () => {
    if (!confirm(`${advertencia}\n¿Querés registrar ${pesos(importe.valor())} para ${perfil.nombre}?`)) return;
    await registrarPago(perfil.id, periodos.value, importe.valor(), dia.value, nota.value.trim(), clave);
    if (formulario.isConnected) recargar("Pago externo registrado.");
  });
  return nodo("details", "", nodo("summary", "", "Registrar pago"), formulario);
}

function corregir(perfil, pago, recargar) {
  const formulario = nodo("form", "vd-grupo");
  const clave = crypto.randomUUID();
  enviar(formulario, "Corregir registro", async () => {
    if (!confirm(`Se registrará una contrapartida de ${pesos(pago.importe)}. La operación original seguirá en el historial. Esta acción no transfiere dinero. ¿Querés continuar?`)) return;
    await registrarPago(perfil.id, pago.titularidad, null, hoy(), "Corrección de pago", clave, pago.id);
    if (formulario.isConnected) recargar("Corrección registrada.");
  });
  return formulario;
}

export function liquidaciones(perfil, recargar) {
  const seccion = nodo("section", "event-card", nodo("h2", "", "Pagos externos"));
  const agregar = nuevoPago(perfil, recargar);
  if (agregar) seccion.append(agregar);
  if (!perfil.pagos.length) {
    seccion.append(nodo("p", "vd-nota", "Todavía no hay pagos registrados."));
    return seccion;
  }
  const historial = nodo("ul", "vd-historial");
  const corregidos = new Set(perfil.pagos.map(pago => pago.reversa_de));
  for (const pago of perfil.pagos) {
    const periodo = perfil.periodos.find(p => p.id === pago.titularidad);
    const dia = pago.fecha.split("-").reverse().join("/");
    const tipo = pago.reversa_de ? "Contrapartida" : corregidos.has(pago.id) ? "Pago corregido" : "Pago registrado";
    const fila = nodo("li", "",
      nodo("strong", "", `${tipo} · ${dia} · ${pesos(pago.importe)}`),
      nodo("p", "vd-nota", periodoTitular(periodo)));
    if (pago.nota) fila.append(nodo("p", "", pago.nota));
    if (!pago.reversa_de && !corregidos.has(pago.id)) fila.append(corregir(perfil, pago, recargar));
    historial.append(fila);
  }
  seccion.append(historial);
  return seccion;
}
