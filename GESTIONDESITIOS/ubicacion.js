import { registrarEvento } from "../analytics.js";
import { supabase } from "../supabase.js";
import { estructuraGestion, mostrarNombreEvento } from "./estructura.js";

export async function GestionUbicacion(app, eventId, navigate) {
  app.innerHTML = estructuraGestion("Gestionar ubicación", `
    <section class="gestion-panel">
      <div class="create-field">
        <label for="gestion-ubicacion">Lugar o dirección</label>
        <input id="gestion-ubicacion" type="text" maxlength="300" placeholder="Ej. Costanera Norte, Buenos Aires" aria-describedby="gestion-ayuda gestion-error" disabled>
        <p id="gestion-ayuda" class="create-field-hint">Escribí el lugar tal como querés que aparezca en la página de venta.</p>
      </div>
    </section>
  `);

  const input = app.querySelector("#gestion-ubicacion");
  const saveButton = app.querySelector("#gestion-save");
  const errorMessage = app.querySelector("#gestion-error");
  const confirmacion = app.querySelector("#gestion-confirmacion");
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
    .select("id, nombre, ubicacion")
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

  mostrarNombreEvento(app, evento.nombre);
  input.value = evento.ubicacion || "";
  let guardado = input.value;
  input.disabled = false;
  input.addEventListener("click", () => {
    void registrarEvento("field_click", { interfaz: "manage_location" });
  });
  input.addEventListener("input", () => {
    saveButton.disabled = input.value === guardado;
    errorMessage.hidden = true;
    confirmacion.textContent = "";
    void registrarEvento("field_changed", { interfaz: "manage_location" });
  });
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
    saveButton.textContent = "Guardando…";
    confirmacion.textContent = "";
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
      input.value = ubicacion;
      guardado = ubicacion;
      confirmacion.textContent = "Ubicación guardada.";
      void registrarEvento("saved", { interfaz: "manage_location" });
    } catch (saveError) {
      console.error("Error actualizando ubicación:", saveError);
      errorMessage.textContent = "No se pudo guardar la ubicación. Volvé a intentarlo.";
      errorMessage.hidden = false;
    } finally {
      saveButton.disabled = input.value === guardado;
      input.disabled = false;
      backButton.disabled = false;
      saveButton.textContent = "Guardar cambios";
    }
  });
}
