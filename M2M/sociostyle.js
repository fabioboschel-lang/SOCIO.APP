import { supabase } from "../supabase.js";
import { planillas } from "./planillas/index.js";

function aplicarColorFondo(color) {
  const visualizacion = document.getElementById("visualizacionContainer");
  if (!visualizacion) return;

  visualizacion.style.backgroundColor = color;
  const rgb = getComputedStyle(visualizacion).backgroundColor.match(/^rgba?\(([\d.,\s]+)\)$/);
  if (!rgb) return;

  const [red, green, blue, opacity = 1] = rgb[1].split(",").map(Number);
  const linear = [red, green, blue].map((channel) => {
    const composited = (channel * opacity + 255 * (1 - opacity)) / 255;
    return composited <= 0.04045 ? composited / 12.92 : ((composited + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  const ink = luminance > 0.179 ? "#000000" : "#ffffff";
  visualizacion.style.setProperty("--event-ink", ink);
  visualizacion.style.setProperty("--event-muted", ink);
}

function aplicarTipografia(tipografia) {
  const visualizacion = document.getElementById("visualizacionContainer");
  if (visualizacion) visualizacion.style.fontFamily = tipografia;
}

function ejecutarPlanilla(numero) {
  const equivalencias = { clasica: 1, simple: 2, moderna: 3 };
  const numeroPlanilla = equivalencias[numero] ?? Number(numero);
  const funcionPlanilla = planillas[numeroPlanilla];
  if (typeof funcionPlanilla === "function") funcionPlanilla();
}

export function previsualizarColorFondo(color) {
  aplicarColorFondo(color);
}

export function previsualizarTipografia(tipografia) {
  aplicarTipografia(tipografia);
}

export function previsualizarPlanilla(numero) {
  ejecutarPlanilla(numero);
}

export async function cargarSocioStyle(eventId, socioId, screen) {
  const { data: estilo, error } = await supabase
    .from("sociostyle")
    .select('eventid, socioid, "color de fondo", planilla, tipografia')
    .eq("eventid", eventId)
    .eq("socioid", socioId)
    .maybeSingle();

  if (error) throw error;
  if (!screen.isConnected || !estilo) return estilo;

  if (estilo["color de fondo"]) aplicarColorFondo(estilo["color de fondo"]);
  if (estilo.tipografia) aplicarTipografia(estilo.tipografia);
  if (estilo.planilla) ejecutarPlanilla(estilo.planilla);
  return estilo;
}
