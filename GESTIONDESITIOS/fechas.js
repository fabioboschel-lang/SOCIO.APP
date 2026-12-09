import { registrarEvento } from "../analytics.js";
import { supabase } from "../supabase.js";

function toLocalDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export async function GestionFechas(app, eventId, navigate) {
  app.innerHTML = `
    <main class="create-view gestion-view">
      <button type="button" class="gestion-back" id="gestion-back">← Volver</button>
      <header class="gestion-header">
        <h1>Gestionar fecha</h1>
        <p>Modificá la fecha y hora actual de este evento.</p>
      </header>
      <section class="gestion-form">
        <div class="create-field">
          <label for="gestion-fecha">Fecha y hora</label>
          <input id="gestion-fecha" type="datetime-local" disabled>
        </div>
      </section>
      <p id="gestion-error" class="gestion-message" role="alert" hidden></p>
      <div class="gestion-actions">
        <button type="button" class="gestion-save" id="gestion-save" disabled>Cargando…</button>
      </div>
    </main>
  `;

  const input = app.querySelector("#gestion-fecha");
  const saveButton = app.querySelector("#gestion-save");
  const errorMessage = app.querySelector("#gestion-error");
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
    saveButton.textContent = "Guardar cambios";
    return;
  }

  const userId = authData.user.id;
  const { data: evento, error } = await supabase
    .from("Eventos")
    .select("id, fecha")
    .eq("id", eventId)
    .eq("ID usuario", userId)
    .maybeSingle();

  if (!saveButton.isConnected) return;
  if (error || !evento) {
    errorMessage.textContent = "No se pudo encontrar el evento seleccionado.";
    errorMessage.hidden = false;
    saveButton.textContent = "Guardar cambios";
    return;
  }

  input.value = evento.fecha ? toLocalDateTime(evento.fecha) : "";
  input.disabled = false;
  input.addEventListener("click", () => {
    void registrarEvento("field_click", { interfaz: "manage_date" });
  });
  input.addEventListener("input", () => {
    void registrarEvento("field_changed", { interfaz: "manage_date" });
  });
  saveButton.disabled = false;
  saveButton.textContent = "Guardar cambios";

  saveButton.addEventListener("click", async () => {
    void registrarEvento("save_click", { interfaz: "manage_date" });
    if (!input.value) {
      errorMessage.textContent = "Seleccioná una fecha y hora.";
      errorMessage.hidden = false;
      input.focus();
      return;
    }

    const fecha = new Date(input.value);
    if (Number.isNaN(fecha.getTime())) {
      errorMessage.textContent = "La fecha ingresada no es válida.";
      errorMessage.hidden = false;
      input.focus();
      return;
    }

    saveButton.disabled = true;
    input.disabled = true;
    backButton.disabled = true;
    saveButton.textContent = "Guardando...";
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
      alert("Fecha actualizada correctamente.");
      void registrarEvento("saved", { interfaz: "manage_date" });
      navigate("home");
    } catch (saveError) {
      console.error("Error actualizando fecha:", saveError);
      errorMessage.textContent = "No se pudo guardar la fecha. Volvé a intentarlo.";
      errorMessage.hidden = false;
    } finally {
      saveButton.disabled = false;
      input.disabled = false;
      backButton.disabled = false;
      saveButton.textContent = "Guardar cambios";
    }
  });
}
