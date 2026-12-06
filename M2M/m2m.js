import { obtenerUsuarioLocal } from "../socioID.js";
import { cargarDatos } from "./cargardatos.js";
import { supabase } from "../supabase.js";
import { obtenerEvento } from "./eventosDB.js";
import { cargarSocioStyle, previsualizarColorFondo, previsualizarTipografia, previsualizarPlanilla } from "./sociostyle.js";
import { obtenerTickets, obtenerCantidadesSeleccionadas } from "./BDC/ticketsDB.js";
import { visualizacionHTML } from "./visualización.js";
import { edicionHTML } from "./edicion.js";
import { alternadorHTML } from "./alternadorHTML.js";
import { inicializarAlternador } from "./alternador.js";

/*
============================================================
VISTA DEL EVENTO
============================================================
*/

export async function m2m(app, eventId) {
  let etapa = "obtener usuario local";

  try {
    const socioId = obtenerUsuarioLocal();

    etapa = "consultar evento seleccionado";
    const eventoSeleccionado = await obtenerEvento(socioId, eventId);

    if (!eventoSeleccionado) {
      throw new Error(
        eventId
          ? \`No se encontró el evento \${eventId} para este socio.\`
          : "No se pudo determinar un evento. Seleccioná un evento desde Home."
      );
    }

    const selectedEventId = eventoSeleccionado.id;

    etapa = "renderizar estructura HTML";
    app.innerHTML = \`
      \${visualizacionHTML}
      \${edicionHTML}
      \${alternadorHTML}
    \`;

    etapa = "inicializar previsualización de personalización";
    document.querySelectorAll('input[name="colorFondo"]').forEach((selector) => {
      selector.addEventListener("change", () => {
        previsualizarColorFondo(selector.value);
      });
    });

    document.querySelectorAll('input[name="tipografia"]').forEach((selector) => {
      selector.addEventListener("change", () => {
        previsualizarTipografia(selector.value);
      });
    });

    document.querySelectorAll('input[name="estetica"]').forEach((selector) => {
      selector.addEventListener("change", () => {
        previsualizarPlanilla(selector.value);
      });
    });

    etapa = "inicializar guardado de personalización";
    const guardarEdicion = document.getElementById("guardarEdicion");

    if (!guardarEdicion) {
      throw new Error("No se encontró el botón guardarEdicion.");
    }

    guardarEdicion.addEventListener("click", async () => {
      const colorFondo = document.querySelector('input[name="colorFondo"]:checked')?.value;
      const tipografia = document.querySelector('input[name="tipografia"]:checked')?.value;
      const estetica = document.querySelector('input[name="estetica"]:checked')?.value;

      if (!socioId || !selectedEventId) {
        alert("No se pudo identificar el socio o el evento.");
        return;
      }

      const actualizaciones = {};

      if (colorFondo) {
        actualizaciones["color de fondo"] = colorFondo;
      }

      if (tipografia) {
        actualizaciones.tipografia = tipografia;
      }

      if (estetica) {
        actualizaciones.planilla = estetica;
      }

      if (Object.keys(actualizaciones).length === 0) {
        alert("Seleccioná al menos una opción antes de guardar.");
        return;
      }

      guardarEdicion.disabled = true;

      try {
        const { data, error } = await supabase
          .from("sociostyle")
          .update(actualizaciones)
          .eq("eventid", selectedEventId)
          .eq("socioid", socioId)
          .select("eventid, socioid");

        if (error) {
          throw error;
        }

        if (!data || data.length === 0) {
          throw new Error("No se encontró la configuración del evento seleccionado.");
        }

        alert("Personalización guardada correctamente.");
      } catch (error) {
        console.error("Error al guardar la personalización:", error);
        alert("No se pudo guardar la personalización.");
      } finally {
        guardarEdicion.disabled = false;
      }
    });

    etapa = "inicializar alternador";
    inicializarAlternador();

    etapa = "cargar sociostyle";
    await cargarSocioStyle(selectedEventId, socioId);

    etapa = "cargar evento";
    await cargarEvento(socioId, selectedEventId, eventoSeleccionado);

  } catch (error) {
    console.error(\`Error inicializando M2M durante: \${etapa}\`, error);
    mostrarError();
  }
}

async function cargarEvento(socioId, eventId, eventoSeleccionado) {
  let etapa = "obtener referencias del HTML";

  try {
    const loading = document.getElementById("eventoLoading");
    const container = document.getElementById("eventoContainer");

    if (!loading || !container) {
      throw new Error("No se encontraron los elementos eventoLoading o eventoContainer.");
    }

    etapa = "consultar tickets en Supabase";
    const tickets = await obtenerTickets(socioId);

    etapa = "cargar datos del evento en el HTML";
    cargarDatos(eventoSeleccionado);

    loading.style.display = "none";
    container.style.display = "block";
  } catch (error) {
    console.error(\`Error cargando evento durante: \${etapa}\`, { socioId, eventId, error });
    throw error;
  }
}

function mostrarError() {
  const loading = document.getElementById("eventoLoading");
  const errorElement = document.getElementById("eventoError");

  if (loading) {
    loading.style.display = "none";
  }

  if (errorElement) {
    errorElement.style.display = "block";
  } else {
    console.error("No se pudo mostrar el error: no existe el elemento eventoError.");
  }
}
