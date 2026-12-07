// CREATE/ubicación independiente.js

/* ========================================
   HTML
======================================== */

export const ubicacionhtml = `

  <div class="create-field">

    <label for="create-ubicacion">
      ¿Dónde se realiza?
    </label>

    <p id="create-ubicacion-hint" class="create-field-hint">
      Buscá tu discoteca o ingresá su dirección.
    </p>

    <input
      type="text"
      id="create-ubicacion"
      name="ubicacion"
      placeholder="Ingresá una discoteca o dirección"
      autocomplete="street-address"
      aria-describedby="create-ubicacion-hint"
    >

    <!-- Place ID -->

    <input
      type="hidden"
      id="create-ubicacion-place-id"
      name="ubicacion_place_id"
    >

    <!-- Coordenadas -->

    <input
      type="hidden"
      id="create-ubicacion-lat"
      name="ubicacion_lat"
    >

    <input
      type="hidden"
      id="create-ubicacion-lng"
      name="ubicacion_lng"
    >

  </div>

`;


/* ========================================
   INICIALIZAR UBICACIÓN
======================================== */

export function initUbicacion() {

  const input =
    document.querySelector(
      "#create-ubicacion"
    );

  if (!input) {
    return;
  }

  input.addEventListener(
    "input",
    () => {

      /* ==============================
         LIMPIAR DATOS DE GOOGLE
         No hay Place ID ni coordenadas
         en la versión de texto libre.
      ============================== */

      const placeIdInput =
        document.querySelector(
          "#create-ubicacion-place-id"
        );

      const latInput =
        document.querySelector(
          "#create-ubicacion-lat"
        );

      const lngInput =
        document.querySelector(
          "#create-ubicacion-lng"
        );

      if (placeIdInput) {
        placeIdInput.value = "";
      }

      if (latInput) {
        latInput.value = "";
      }

      if (lngInput) {
        lngInput.value = "";
      }

    }
  );

}
