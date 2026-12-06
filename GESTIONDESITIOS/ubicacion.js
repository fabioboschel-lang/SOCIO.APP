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
          <input id="gestion-ubicacion" type="text" maxlength="300" placeholder="Ingresá una discoteca o dirección">
        </div>
      </section>
      <p id="gestion-error" class="gestion-message" role="alert" hidden></p>
      <div class="gestion-actions">
        <button type="button" class="gestion-save" id="gestion-save">Guardar cambios</button>
      </div>
    </main>
  `;

  const input = app.querySelector("#gestion-ubicacion");
  const saveButton = app.querySelector("#gestion-save");
  const errorMessage = app.querySelector("#gestion-error");
  app.querySelector("#gestion-back").addEventListener("click", () => navigate("home"));

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData?.user) {
    errorMessage.textContent = "La sesión no está disponible. Volvé a iniciar sesión.";
    errorMessage.hidden = false;
    saveButton.disabled = true;
    return;
  }

  const userId = authData.user.id;
  const { data: evento, error } = await supabase
    .from("Eventos")
    .select("id, ubicacion")
    .eq("id", eventId)
    .eq("ID usuario", userId)
    .maybeSingle();

  if (error || !evento) {
    errorMessage.textContent = "No se pudo encontrar el evento seleccionado.";
    errorMessage.hidden = false;
    saveButton.disabled = true;
    return;
  }

  input.value = evento.ubicacion || "";

  saveButton.addEventListener("click", async () => {
    const ubicacion = input.value.trim();
    if (!ubicacion) {
      errorMessage.textContent = "Ingresá una ubicación.";
      errorMessage.hidden = false;
      input.focus();
      return;
    }

    saveButton.disabled = true;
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

      alert("Ubicación actualizada correctamente.");
      navigate("home");
    } catch (saveError) {
      console.error("Error actualizando ubicación:", saveError);
      errorMessage.textContent = saveError?.message || "No se pudo guardar la ubicación.";
      errorMessage.hidden = false;
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Guardar cambios";
    }
  });
}
