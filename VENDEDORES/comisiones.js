import { nodo } from "./vista.js";

const ars = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });

// Las RPC expresan pesos o porcentajes con hasta dos decimales.
// Sumar centavos y centésimas de punto con enteros, incluso al calcular ejemplos.
export function centavos(valor) {
  const [parte, fraccion = ""] = String(valor ?? 0).split(".");
  return BigInt(parte + fraccion.padEnd(2, "0"));
}

export function moneda(importe) {
  const absoluto = importe < 0n ? -importe : importe;
  return ars.format(`${importe < 0n ? "-" : ""}${absoluto / 100n}.${String(absoluto % 100n).padStart(2, "0")}`);
}

export const pesos = valor => moneda(centavos(valor));

export function saldos(periodos) {
  let pagado = 0n, pendiente = 0n, ajuste = 0n;
  for (const periodo of periodos) {
    const importe = centavos(periodo.pagada);
    const diferencia = centavos(periodo.generada) - importe;
    pagado += importe;
    // No compensar la deuda con una persona con el crédito de otra.
    if (diferencia < 0n) ajuste -= diferencia;
    else pendiente += diferencia;
  }
  return { pagado, pendiente, ajuste };
}

export function comision(tipo, valor) {
  if (tipo === "fija") return pesos(valor) + " por entrada";
  if (tipo === "porcentaje") return String(valor).replace(".", ",") + " %";
  return "Comisión no configurada";
}

function ejemplo(tipo, valor) {
  if (tipo === "ninguna") return "Podés acordar una comisión más adelante.";
  const monto = centavos(valor);
  const total = tipo === "fija" ? 3n * monto : 3n * 100n * monto;
  const base = tipo === "fija" ? "" : " de $10.000";
  return `Por ejemplo, por 3 entradas${base} se generarían ${moneda(total)} de comisión.`;
}

export function campoImporte(rotulo) {
  const campo = nodo("input");
  campo.type = "text";
  campo.inputMode = "decimal";
  campo.required = true;
  campo.maxLength = 15;
  campo.pattern = "[0-9]+([.,][0-9]{1,2})?";
  campo.title = "Ingresá un número positivo o cero, con hasta dos decimales y sin separador de miles.";
  return { campo, elemento: nodo("label", "", rotulo, campo), valor: () => campo.value.replace(",", ".") };
}

export function configurarComision(perfil, asignacion) {
  const porEvento = asignacion !== undefined;
  const opciones = nodo("select");
  if (porEvento) opciones.add(new Option("Heredar del perfil", "heredar"));
  opciones.add(new Option("Sin comisión", "ninguna"));
  opciones.add(new Option("Porcentaje", "porcentaje"));
  opciones.add(new Option("Importe fijo por entrada", "fija"));
  opciones.value = porEvento ? asignacion?.modo ?? "heredar" : perfil.tipo;
  const rotulo = porEvento ? "Comisión del evento" : "Comisión predeterminada";
  const etiqueta = nodo("span");
  const monto = campoImporte(etiqueta);
  monto.campo.value = (porEvento ? asignacion?.excepcion : perfil.valor) ?? "";
  const ayuda = nodo("p", "vd-nota");
  const grupo = nodo("div", "vd-grupo",
    nodo("div", "vd-columnas", nodo("label", "", rotulo, opciones), monto.elemento), ayuda);

  function actualizar() {
    const tipo = opciones.value;
    const sinValor = tipo === "heredar" || tipo === "ninguna";
    monto.elemento.hidden = monto.campo.disabled = sinValor;
    etiqueta.textContent = tipo === "porcentaje" ? "Porcentaje (%)" : "Importe por entrada (ARS)";
    monto.campo.setCustomValidity("");
    if (tipo === "porcentaje" && monto.campo.validity.valid && centavos(monto.valor()) > 10000n) {
      monto.campo.setCustomValidity("El porcentaje no puede superar el 100 %.");
    }
    const acuerdo = tipo === "heredar" ? perfil : { tipo, valor: monto.valor() };
    ayuda.textContent = monto.campo.validity.valid
      ? (tipo === "heredar" ? comision(perfil.tipo, perfil.valor) + ". " : "") + ejemplo(acuerdo.tipo, acuerdo.valor)
      : "Ingresá el valor con hasta dos decimales.";
  }
  opciones.addEventListener("change", () => {
    monto.campo.value = "";
    actualizar();
  });
  monto.campo.addEventListener("input", actualizar);
  actualizar();

  return {
    grupo,
    leer: () => ({ tipo: opciones.value, valor: monto.campo.disabled ? null : monto.valor() })
  };
}
