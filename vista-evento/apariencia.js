// Este módulo se comparte con la vista previa de SOCIO.APP.
export const plantillas = Object.freeze({
  clasica: { nombre: "Clásica", enfoque: "Editorial", fondo: "#f7f1e7", acento: "#a13d27", fuente: "Georgia" },
  simple: { nombre: "Simple", enfoque: "Compacta", fondo: "#eff2e9", acento: "#285646", fuente: "Arial" },
  moderna: { nombre: "Moderna", enfoque: "Inmersiva", fondo: "#201a19", acento: "#ffac73", fuente: "Arial" }
});

const equivalencias = { 1: "clasica", 2: "simple", 3: "moderna" };
const hex = /^#[0-9a-f]{6}$/i;
const abreviado = /^#[0-9a-f]{3}$/i;
export const fuentes = Object.freeze({
  auto: "Según planilla", Georgia: "Georgia · Serif", Arial: "Arial · Sans",
  "Times New Roman": "Times New Roman", Verdana: "Verdana", "Courier New": "Courier New",
  "Trebuchet MS": "Trebuchet MS", Garamond: "Garamond", Tahoma: "Tahoma"
});
export const encuadres = Object.freeze({
  left: "Izquierda", center: "Centro", right: "Derecha", top: "Arriba", bottom: "Abajo"
});
export const botones = Object.freeze(["Comprar entradas", "Continuar", "Reservar mi lugar"]);

export function normalizarColor(color, predeterminado) {
  if (typeof color !== "string") return predeterminado;
  const valor = color.trim().toLowerCase();
  if (hex.test(valor)) return valor;
  if (abreviado.test(valor)) return "#" + [...valor.slice(1)].map(canal => canal.repeat(2)).join("");
  return predeterminado;
}

export function resolverApariencia(estilo) {
  const clave = estilo?.planilla;
  const planilla = Object.hasOwn(plantillas, clave) ? clave :
    Object.hasOwn(equivalencias, clave) ? equivalencias[clave] : "clasica";
  const base = plantillas[planilla];
  const opciones = estilo?.apariencia?.version === 1 ? estilo.apariencia : null;
  const fuente = estilo?.tipografia;
  const automatica = opciones?.tipografiaAutomatica && fuente === base.fuente;
  return {
    planilla,
    fondo: normalizarColor(estilo?.["color de fondo"], base.fondo),
    acento: normalizarColor(opciones?.acento, base.acento),
    fuente: automatica || !Object.hasOwn(fuentes, fuente) ? "auto" : fuente,
    encuadre: Object.hasOwn(encuadres, opciones?.encuadre) ? opciones.encuadre : "center",
    boton: botones.includes(opciones?.boton) ? opciones.boton : botones[0]
  };
}

export function serializarApariencia(config, admiteOpciones) {
  return {
    planilla: config.planilla,
    "color de fondo": config.fondo,
    tipografia: config.fuente === "auto" ? plantillas[config.planilla].fuente : config.fuente,
    ...(admiteOpciones && { apariencia: {
      version: 1,
      acento: config.acento,
      tipografiaAutomatica: config.fuente === "auto",
      encuadre: config.encuadre,
      boton: config.boton
    } })
  };
}

const canales = color => [1, 3, 5].map(indice => parseInt(color.slice(indice, indice + 2), 16));

function luminancia(color) {
  const [r, g, b] = canales(color).map(valor => {
    const canal = valor / 255;
    return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function tinta(fondo) {
  const valor = luminancia(fondo);
  return 1.05 / (valor + 0.05) >= (valor + 0.05) / 0.05 ? "#ffffff" : "#000000";
}

export function colorSuperficie(fondo, texto) {
  const contraste = texto === "#000000" ? 0 : 255;
  return "#" + canales(fondo).map(canal =>
    Math.round(canal * 0.94 + contraste * 0.06).toString(16).padStart(2, "0")
  ).join("");
}
