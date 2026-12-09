import { fechahtml, initFecha } from "../CREATE/fecha.js";
import { registrarEvento } from "../analytics.js";
import { supabase } from "../supabase.js";
import { estructuraGestion, mostrarNombreEvento } from "./estructura.js";

export async function GestionFechas(app, eventId, navigate) {
  app.innerHTML = estructuraGestion("Gestionar fecha", `
    <section class="gestion-panel" id="gestion-panel-fecha" inert aria-busy="true">
      ${fechahtml}
    </section>
  `);

  const panel = app.querySelector("#gestion-panel-fecha");
  const picker = panel.querySelector("#create-fecha-picker");
  const hora = panel.querySelector("#create-fecha-hour");
  const saveButton = app.querySelector("#gestion-save");
  const errorMessage = app.querySelector("#gestion-error");
  const confirmacion = app.querySelector("#gestion-confirmacion");
  const backButton = app.querySelector("#gestion-back");
  void registrarEvento("view", { interfaz: "manage_date" });
  backButton.addEventListener("click", () => {
    void registrarEvento("back_click", { interfaz: "manage_date" });
    navigate("home");
  });

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (!saveButton.isConnected) return;
  if (authError || !authData?.user) {
    errorMessage.textContent = "La sesión no está disponible. Volvé a iniciar sesión.";
    errorMessage.hidden = false;
    panel.removeAttribute("aria-busy");
    saveButton.textContent = "Guardar cambios";
    return;
  }

  const userId = authData.user.id;
  const { data: evento, error } = await supabase
    .from("Eventos")
    .select("id, nombre, fecha")
    .eq("id", eventId)
    .eq("ID usuario", userId)
    .maybeSingle();

  if (!saveButton.isConnected) return;
  if (error || !evento) {
    errorMessage.textContent = "No se pudo encontrar el evento seleccionado.";
    errorMessage.hidden = false;
    panel.removeAttribute("aria-busy");
    saveButton.textContent = "Guardar cambios";
    return;
  }

  mostrarNombreEvento(app, evento.nombre);
  initFecha(evento.fecha, { permitirPasadas: true, registrarCambios: false });
  let guardado = evento.fecha ? picker.dataset.value : null;
  panel.inert = false;
  panel.removeAttribute("aria-busy");
  saveButton.disabled = picker.dataset.value === guardado;
  saveButton.textContent = "Guardar cambios";

  picker.addEventListener("click", () => {
    void registrarEvento("field_click", { interfaz: "manage_date" });
  });
  picker.addEventListener("change", () => {
    saveButton.disabled = picker.dataset.value === guardado;
    errorMessage.hidden = true;
    confirmacion.textContent = "";
    void registrarEvento("field_changed", { interfaz: "manage_date" });
  });

  saveButton.addEventListener("click", async () => {
    void registrarEvento("save_click", { interfaz: "manage_date" });
    const seleccion = picker.dataset.value;
    const fecha = new Date(seleccion);
    if (Number.isNaN(fecha.getTime())) {
      errorMessage.textContent = "La fecha ingresada no es válida.";
      errorMessage.hidden = false;
      hora.focus();
      return;
    }

    saveButton.disabled = true;
    panel.inert = true;
    panel.setAttribute("aria-busy", "true");
    backButton.disabled = true;
    saveButton.textContent = "Guardando…";
    confirmacion.textContent = "";
    errorMessage.hidden = true;

    try {
      const { data, error: updateError } = await supabase
        .from("Eventos")
        .update({ fecha: fecha.toISOString() })
        .eq("id", eventId)
        .eq("ID usuario", userId)
        .select("id")
        .maybeSingle();

      if (updateError) throw updateError;
      if (!data) throw new Error("No se pudo actualizar la fecha.");

      if (!saveButton.isConnected) return;
      guardado = seleccion;
      confirmacion.textContent = "Fecha guardada.";
      void registrarEvento("saved", { interfaz: "manage_date" });
    } catch (saveError) {
      console.error("Error actualizando fecha:", saveError);
      errorMessage.textContent = "No se pudo guardar la fecha. Volvé a intentarlo.";
      errorMessage.hidden = false;
    } finally {
      saveButton.disabled = picker.dataset.value === guardado;
      panel.inert = false;
      panel.removeAttribute("aria-busy");
      backButton.disabled = false;
      saveButton.textContent = "Guardar cambios";
    }
  });
}
