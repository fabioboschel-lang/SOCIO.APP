import { registrarEvento } from "../analytics.js";
import { obtenerUsuarioLocal } from "../socioID.js";
import { cargarDatos } from "./cargardatos.js";
import { supabase } from "../supabase.js";
import { obtenerEvento } from "./eventosDB.js";
import { cargarSocioStyle, previsualizarColorFondo, previsualizarTipografia, previsualizarPlanilla } from "./sociostyle.js";
import { obtenerTickets } from "./BDC/ticketsDB.js";
import { visualizacionHTML } from "./visualización.js";
import { edicionHTML } from "./edicion.js";
import { alternadorHTML } from "./alternadorHTML.js";
import { inicializarAlternador } from "./alternador.js";

export function m2m(app, eventId, navigate) {
  const socioId = obtenerUsuarioLocal();

  app.innerHTML = `
    <button type="button" class="gestion-back" id="m2m-back">← Mis eventos</button>
    ${visualizacionHTML}
    ${edicionHTML}
    ${alternadorHTML}
  `;

  const back = app.querySelector("#m2m-back");
  const loading = app.querySelector("#eventoLoading");
  const preview = app.querySelector("#eventoContainer");
  const errorMessage = app.querySelector("#eventoError");
  const saveButton = app.querySelector("#guardarEdicion");
  const saveStatus = app.querySelector("#m2m-save-status");
  const controls = app.querySelector("#selectorColores");
  const cleanAlternator = inicializarAlternador();
  void registrarEvento("view", { interfaz: "editor" });

  back.addEventListener("click", () => {
    void registrarEvento("back_click", { interfaz: "editor" });
    navigate("home");
  });
  const fields = [
    { name: "colorFondo", analyticsEvent: "color_changed", column: "color de fondo", apply: previsualizarColorFondo },
    { name: "tipografia", analyticsEvent: "font_changed", column: "tipografia", apply: previsualizarTipografia },
    { name: "estetica", analyticsEvent: "layout_changed", column: "planilla", apply: previsualizarPlanilla }
  ];

  function setEditingEnabled(enabled) {
    controls.toggleAttribute("inert", !enabled);
    saveButton.disabled = !enabled;
  }

  async function load() {
    setEditingEnabled(false);

    try {
      const event = await obtenerEvento(socioId, eventId);
      if (!back.isConnected) return;
      if (!event) throw new Error("Evento no disponible.");

      cargarDatos(event);
      loading.style.display = "none";
      preview.style.display = "block";

      obtenerTickets(event.id).catch((error) => {
        console.error("No se pudieron cargar las entradas para la vista previa:", error);
      });

      let style;
      try {
        style = await cargarSocioStyle(event.id, socioId, back);
      } catch (error) {
        console.error("Error cargando la personalización:", error);
        if (back.isConnected) saveStatus.textContent = "No se pudo cargar la personalización. Volvé a abrir esta pantalla.";
        return;
      }
      if (!back.isConnected) return;

      for (const { name, column, apply, analyticsEvent } of fields) {
        const savedValue = style?.[column];
        const value = column === "planilla"
          ? ({ 1: "clasica", 2: "simple", 3: "moderna" }[savedValue] ?? savedValue)
          : savedValue;

        for (const option of controls.querySelectorAll(`input[name="${name}"]`)) {
          option.checked = option.value === value;
          option.addEventListener("change", () => {
            void registrarEvento(analyticsEvent, { interfaz: "editor" });
            apply(option.value);
            saveStatus.textContent = "";
          });
        }
      }
      setEditingEnabled(true);

      saveButton.addEventListener("click", async () => {
        if (saveButton.disabled) return;
        void registrarEvento("save_click", { interfaz: "editor" });

        const changes = {};
        for (const { name, column } of fields) {
          const option = controls.querySelector(`input[name="${name}"]:checked`);
          if (option) changes[column] = option.value;
        }

        if (Object.keys(changes).length === 0) {
          saveStatus.textContent = "Seleccioná al menos una opción antes de guardar.";
          return;
        }

        setEditingEnabled(false);
        saveStatus.textContent = "Guardando…";
        let insertUnconfirmed = !style;

        try {
          const query = supabase.from("sociostyle");
          const write = style
            ? query.update(changes).eq("eventid", event.id).eq("socioid", socioId)
            : query.insert({ ...changes, eventid: event.id, socioid: socioId });
          const { data, error, status } = await write.select("eventid, socioid").maybeSingle();
          if (error && status >= 400 && status < 500 && status !== 408) insertUnconfirmed = false;
          if (error || !data) throw error ?? new Error("No se confirmó la personalización.");
          insertUnconfirmed = false;
          style = { ...style, ...changes };
          saveStatus.textContent = "Personalización guardada.";
          void registrarEvento("saved", { interfaz: "editor" });
        } catch (error) {
          console.error("Error guardando la personalización:", error);
          saveStatus.textContent = insertUnconfirmed
            ? "No pudimos confirmar la personalización. Volvé a abrir el editor para revisarla."
            : "No se pudo guardar la personalización. Volvé a intentarlo.";
        } finally {
          setEditingEnabled(!insertUnconfirmed);
        }
      });
    } catch (error) {
      console.error("Error inicializando la edición:", error);
      loading.style.display = "none";
      errorMessage.style.display = "block";
    }
  }

  load();
  return cleanAlternator;
}
