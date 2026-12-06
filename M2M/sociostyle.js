import { supabase } from "../supabase.js";
import { planillas } from "./planillas/index.js";

function aplicarColorFondo(color) {
  const visualizacion = document.getElementById("visualizacionContainer");

  if (visualizacion) {
    visualizacion.style.backgroundColor = color;
  }
}

function aplicarTipografia(tipografia) {
  document.body.style.fontFamily = tipografia;
  document.documentElement.style.fontFamily = tipografia;

  document.querySelectorAll("*").forEach((elemento) => {
    elemento.style.fontFamily = tipografia;
  });
}

function ejecutarPlanilla(numero) {
  const equivalencias = {
    clasica: 1,
    simple: 2,
    moderna: 3
  };

  const numeroPlanilla = equivalencias[numero] ?? Number(numero);
  const funcionPlanilla = planillas[numeroPlanilla];

  if (typeof funcionPlanilla !== "function") {
    console.error("No existe la planilla:", numero);
    return;
  }

  funcionPlanilla();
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

export async function cargarSocioStyle(eventId, socioId) {
  try {
    const { data: estilo, error } = await supabase
      .from("sociostyle")
      .select(\`
        eventid,
        socioid,
        "color de fondo",
        planilla,
        tipografia
      \`)
      .eq("eventid", eventId)
      .eq("socioid", socioId)
      .maybeSingle();

    if (error) {
      console.error("Error obteniendo sociostyle:", { eventId, socioId, error });
      return;
    }

    if (!estilo) {
      console.error("No existe configuración sociostyle para el evento:", eventId);
      return;
    }

    aplicarColorFondo(estilo["color de fondo"]);
    aplicarTipografia(estilo.tipografia);
    ejecutarPlanilla(estilo.planilla);
  } catch (error) {
    console.error("Excepción inesperada cargando o aplicando sociostyle:", { eventId, socioId, error });
    throw error;
  }
}
