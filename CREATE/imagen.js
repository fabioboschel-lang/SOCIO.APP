// CREATE/imagen.js

export const imagenhtml = `



  <div class="create-field">

    <label for="create-imagen">
      Imagen de portada
    </label>

    <label
      for="create-imagen"
      class="create-image-picker"
    >

      <span class="create-image-placeholder">
        Seleccionar imagen
      </span>

      <img
        id="create-image-preview"
        class="create-image-preview"
        alt="Vista previa de la imagen del evento"
        hidden
      >

    </label>

    <input
      type="file"
      id="create-imagen"
      name="imagen"
      accept="image/*"
      aria-describedby="create-imagen-hint"
      required
    >

    <p id="create-image-filename"></p>

    <small id="create-imagen-hint" class="create-field-hint">
Elegí una foto o un afiche de hasta 10 MB.
    </small>

  </div>



`;