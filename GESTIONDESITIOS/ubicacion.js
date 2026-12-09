import { registrarEvento } from "../analytics.js";
import { supabase } from "../supabase.js";

export async function GestionUbicacion(app, eventId, navigate) {
  app.innerHTML = `
    <main class="create-view gestion-view">
      <button type="button" class="gestion-back" id="gestion-back">← Volver</button>
      <header class="gestion-header">
        <h1>Gestionar ubicación</h1>
        <p>Modificá la dirección o el lugar donde se realiza el evento.</p>
      </header>
      <section class="gestion-form">
        <div class="create-field">
          <label for="gestion-ubicacion">Ubicación del evento</label>
          <input id="gestion-ubicacion" type="text" maxlength="300" placeholder="Ingresá una discoteca o dirección" disabled>
        </div>
      </section>
      <p id="gestion-error" class="gestion-message" role="alert" hidden></p>
      <div class="gestion-actions">
        <button type="button" class="gestion-save" id="gestion-save" disabled>Cargando…</button>
      </div>
    </main>
  `;

  const input = app.querySelector("#gestion-ubicacion");
  const saveButton = app.querySelector("#gestion-save");
  const errorMessage = app.querySelector("#gestion-error");
  const backButton = app.querySelector("#gestion-back");
  void registrarEvento("view", { interfaz: "manage_location" });
  backButton.addEventListener("click", () => {
    void registrarEvento("back_click", { interfaz: "manage_location" });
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
    .select("id, ubicacion")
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

  input.value = evento.ubicacion || "";
  input.disabled = false;
  input.addEventListener("click", () => {
    void registrarEvento("field_click", { interfaz: "manage_location" });
  });
  input.addEventListener("input", () => {
    void registrarEvento("field_changed", { interfaz: "manage_location" });
  });
  saveButton.disabled = false;
  saveButton.textContent = "Guardar cambios";

  saveButton.addEventListener("click", async () => {
    void registrarEvento("save_click", { interfaz: "manage_location" });
    const ubicacion = input.value.trim();
    if (!ubicacion) {
      errorMessage.textContent = "Ingresá una ubicación.";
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
        .update({ ubicacion })
        .eq("id", eventId)
        .eq("ID usuario", userId)
        .select("id")
        .maybeSingle();

      if (updateError) throw updateError;
      if (!data) throw new Error("No se pudo actualizar la ubicación.");

      if (!saveButton.isConnected) return;
      alert("Ubicación actualizada correctamente.");
      void registrarEvento("saved", { interfaz: "manage_location" });
      navigate("home");
    } catch (saveError) {
      console.error("Error actualizando ubicación:", saveError);
      errorMessage.textContent = "No se pudo guardar la ubicación. Volvé a intentarlo.";
      errorMessage.hidden = false;
    } finally {
      saveButton.disabled = false;
      input.disabled = false;
      backButton.disabled = false;
      saveButton.textContent = "Guardar cambios";
    }
  });
}
