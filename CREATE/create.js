import { registrarEvento } from "../analytics.js";
// CREATE/create.js

import { navigate } from "../navigate.js";
import { supabase } from "../supabase.js";
import { obtenerUsuarioLocal } from "../socioID.js";

import { nombrehtml } from "./nombre.js";
import { imagenhtml } from "./imagen.js";

import {
  ubicacionhtml,
  initUbicacion
} from "./ubicacion.js";

import {
  fechahtml,
  initFecha
} from "./fecha.js";



export function Create(app) {
  const analyticsSteps = ["create_name", "create_schedule", "create_image"];

  const userId = obtenerUsuarioLocal();
  const draftKey = userId ? `passflow-event-draft-${userId}` : null;
  let draft;
  try {
    draft = draftKey ? JSON.parse(sessionStorage.getItem(draftKey)) : null;
  } catch {
    draft = null;
  }

  const dateExpired = draft?.step === 2 && !(new Date(draft.date) > new Date());
  let currentStep = dateExpired ? 1 : ([1, 2].includes(draft?.step) ? draft.step : 0);
  let isPublishing = false;
  let publicationUnconfirmed = draft?.pending === true;
  let publicationReviewed = draft?.reviewed === true;


  app.innerHTML = `

    <main class="create-view">

      <!-- ========================================
           FLECHA VOLVER
      ======================================== -->

      <button
        type="button"
        id="create-back"
        class="create-back"
        aria-label="Volver"
      >
        ←
      </button>


      <!-- ========================================
           ENCABEZADO
      ======================================== -->

      <header class="create-header">

        <h1></h1>

        <p></p>

      </header>


      <!-- ========================================
           FORMULARIO
      ======================================== -->

      <form
        id="create-form"
        novalidate
      >

        <!-- ========================================
             PANTALLAS
        ======================================== -->

        <div id="create-steps">

          <!-- ======================================
               PASO 1 - NOMBRE
          ====================================== -->

          <div
            id="create-nombre-step"
            class="create-step"
          >

            ${nombrehtml}

          </div>


          <!-- ======================================
               PASO 2 - UBICACIÓN + FECHA
          ====================================== -->

          <div
            id="create-ubicacion-fecha-step"
            class="create-step"
          >

            ${ubicacionhtml}

            ${fechahtml}

          </div>


          <!-- ======================================
               PASO 3 - IMAGEN
          ====================================== -->

          <div
            id="create-imagen-step"
            class="create-step"
          >

            ${imagenhtml}

          </div>


        </div>


        <!-- ========================================
             ACCIONES
        ======================================== -->

        <div class="create-actions">

          <button
            type="submit"
            id="create-next"
            class="create-btn create-btn-primary"
          >
            Continuar
          </button>

        </div>


        <!-- ========================================
             ERROR
        ======================================== -->

        <p
          id="create-error"
          class="create-error"
          role="alert"
          hidden
        ></p>
        <p id="create-note" role="status" hidden></p>
        <button type="button" id="create-check" class="create-btn create-btn-primary" hidden>
          Ver mis eventos
        </button>
        <button type="button" id="create-restart" class="create-btn create-btn-secondary" hidden>
          Empezar otro evento
        </button>

      </form>


      <!-- ========================================
           PROGRESO
      ======================================== -->

      <div class="create-progress">

        <div class="create-progress-info">
          <span id="create-step-number"></span>
        </div>

        <div class="create-progress-track">

          <div
            id="create-progress-bar"
            class="create-progress-bar"
          ></div>

        </div>

      </div>

    </main>
  `;


  /* ========================================
     REFERENCIAS
  ======================================== */

  const form =
    app.querySelector("#create-form");


  const backButton =
    app.querySelector("#create-back");


  const nextButton =
    app.querySelector("#create-next");


  const createActions =
    app.querySelector(".create-actions");


  const stepNumber =
    app.querySelector("#create-step-number");


  const progressBar =
    app.querySelector("#create-progress-bar");


  const errorMessage =
    app.querySelector("#create-error");
  const note = app.querySelector("#create-note");

  const checkButton = app.querySelector("#create-check");
  const restartButton = app.querySelector("#create-restart");
  checkButton.addEventListener("click", () => {
    void registrarEvento("check_publication_click", { interfaz: "create_image" });
    publicationReviewed = true;
    saveDraft();
    navigate("home");
  });
  restartButton.addEventListener("click", () => {
    void registrarEvento("restart_click", { interfaz: "create_image" });
    clearDraft();
    navigate("create");
  });


  const stepElements = [

    app.querySelector(
      "#create-nombre-step"
    ),

    app.querySelector(
      "#create-ubicacion-fecha-step"
    ),

    app.querySelector(
      "#create-imagen-step"
    )

  ];


  const totalSteps =
    stepElements.length;


  initUbicacion();

  const nameInput = app.querySelector("#create-nombre");
  const locationInput = app.querySelector("#create-ubicacion");
  const datePicker = app.querySelector("#create-fecha-picker");
  nameInput.value = typeof draft?.name === "string" ? draft.name : "";
  locationInput.value = typeof draft?.location === "string" ? draft.location : "";
  initFecha(draft?.date);
  nameInput.addEventListener("click", () => {
    void registrarEvento("name_click", { interfaz: "create_name" });
  });
  locationInput.addEventListener("click", () => {
    void registrarEvento("location_click", { interfaz: "create_schedule" });
  });

  form.addEventListener("input", (event) => {
    if (event.target === nameInput && nameInput.value.trim()) {
      void registrarEvento("name_entered", { interfaz: "create_name" });
    }
    if (event.target === locationInput && locationInput.value.trim()) {
      void registrarEvento("location_entered", { interfaz: "create_schedule" });
    }
    if (event.target === nameInput || event.target === locationInput) saveDraft();
  });
  datePicker.addEventListener("change", saveDraft);

  function saveDraft() {
    if (!draftKey) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({
        step: currentStep,
        name: nameInput.value,
        location: locationInput.value,
        date: datePicker.dataset.value,
        pending: publicationUnconfirmed,
        reviewed: publicationReviewed
      }));
    } catch {
      // El formulario sigue disponible si el navegador bloquea el almacenamiento.
    }
  }

  function clearDraft() {
    if (!draftKey) return;
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      // El panel sigue disponible si el navegador bloquea el almacenamiento.
    }
  }


  /* ========================================
     POSICIÓN DEL BOTÓN CON TECLADO MÓVIL
  ======================================== */

  const visualViewport =
    window.visualViewport;


  function updateKeyboardPosition() {

    if (!visualViewport) {
      return;
    }


    const keyboardHeight =
      window.innerHeight -
      visualViewport.height;


    if (
      keyboardHeight > 100
    ) {

      createActions.style.bottom =
        `${keyboardHeight + 6}px`;

    } else {

      createActions.style.bottom =
        "";
    }
  }


  if (visualViewport) {

    visualViewport.addEventListener(
      "resize",
      updateKeyboardPosition
    );


    visualViewport.addEventListener(
      "scroll",
      updateKeyboardPosition
    );
  }


  window.addEventListener(
    "resize",
    updateKeyboardPosition
  );


  updateKeyboardPosition();


  /* ========================================
     PREVIEW DE IMAGEN
  ======================================== */

  const imageInput =
    app.querySelector(
      "#create-imagen"
    );


  const imagePreview =
    app.querySelector(
      "#create-image-preview"
    );


  const imagePlaceholder =
    app.querySelector(
      ".create-image-placeholder"
    );


  let imagePreviewUrl =
    null;


  if (
    imageInput &&
    imagePreview &&
    imagePlaceholder
  ) {

    imageInput.addEventListener("click", () => {
      void registrarEvento("image_picker_click", { interfaz: "create_image" });
    });
    imageInput.addEventListener(
      "change",
      () => {
        note.hidden = true;

        const file =
          imageInput.files?.[0];


        if (imagePreviewUrl) {

          URL.revokeObjectURL(
            imagePreviewUrl
          );

          imagePreviewUrl =
            null;
        }


        if (!file) {

          imagePreview.removeAttribute(
            "src"
          );

          imagePreview.hidden =
            true;

          imagePlaceholder.hidden =
            false;

          return;
        }


        void registrarEvento("image_selected", { interfaz: "create_image" });
        imagePreviewUrl =
          URL.createObjectURL(
            file
          );


        imagePreview.src =
          imagePreviewUrl;


        imagePreview.hidden =
          false;


        imagePlaceholder.hidden =
          true;
      }
    );
  }


  /* ========================================
     ERROR
  ======================================== */

  function showError(message) {

    errorMessage.textContent =
      message;

    errorMessage.hidden =
      false;
  }


  function clearError() {

    errorMessage.textContent =
      "";

    errorMessage.hidden =
      true;
  }


  /* ========================================
     MOSTRAR PANTALLA ACTUAL
  ======================================== */

  function renderStep() {
    void registrarEvento("view", { interfaz: analyticsSteps[currentStep] });

    stepElements.forEach(
      (section, index) => {

        section.style.display =
          index === currentStep
            ? "block"
            : "none";
      }
    );


    const current =
      currentStep + 1;


    const isLast =
      currentStep ===
      totalSteps - 1;


    stepNumber.textContent =
      `Paso ${current} de ${totalSteps}`;


    progressBar.style.width =
      `${(current / totalSteps) * 100}%`;


    nextButton.textContent =
      isLast
        ? "Publicar evento"
        : "Continuar";


    nextButton.disabled = isPublishing || publicationUnconfirmed;
    backButton.disabled = isPublishing || publicationUnconfirmed;
    imageInput.disabled = isPublishing || publicationUnconfirmed;
    saveDraft();
  }


  /* ========================================
     VALIDAR NOMBRE
  ======================================== */

  function validateNombre() {

    const input =
      app.querySelector(
        "#create-nombre"
      );


    const value =
      input.value.trim();


    if (!value) {

      input.setCustomValidity(
        "Ingresá el nombre del evento."
      );

      input.reportValidity();

      input.setCustomValidity("");

      return false;
    }


    if (
      value.length < 3
    ) {

      input.setCustomValidity(
        "El nombre debe tener al menos 3 caracteres."
      );

      input.reportValidity();

      input.setCustomValidity("");

      return false;
    }


    return true;
  }


  /* ========================================
     VALIDAR IMAGEN
  ======================================== */

  function validateImagen() {

    const input =
      app.querySelector(
        "#create-imagen"
      );


    const file =
      input.files?.[0];


    if (!file) {

      input.setCustomValidity(
        "Seleccioná una imagen para el evento."
      );

      input.reportValidity();

      input.setCustomValidity("");

      return false;
    }


    if (
      !file.type.startsWith(
        "image/"
      )
    ) {

      input.setCustomValidity(
        "El archivo debe ser una imagen."
      );

      input.reportValidity();

      input.setCustomValidity("");

      return false;
    }


    const maxSize =
      10 * 1024 * 1024;


    if (
      file.size > maxSize
    ) {

      input.setCustomValidity(
        "La imagen no puede superar los 10 MB."
      );

      input.reportValidity();

      input.setCustomValidity("");

      return false;
    }


    return true;
  }


  /* ========================================
     VALIDAR UBICACIÓN
  ======================================== */

  function validateUbicacion() {

    const input =
      app.querySelector(
        "#create-ubicacion"
      );


    const value =
      input.value.trim();


    if (!value) {

      input.setCustomValidity(
        "Ingresá la ubicación del evento."
      );

      input.reportValidity();

      input.setCustomValidity("");

      return false;
    }


    return true;
  }


  /* ========================================
     VALIDAR FECHA
  ======================================== */

  function validateFecha() {

    const picker =
      app.querySelector(
        "#create-fecha-picker"
      );


    const hourDisplay =
      app.querySelector(
        "#create-fecha-hour"
      );


    const value =
      picker?.dataset.value ||
      "";


    if (!value) {

      showError(
        "Seleccioná la fecha y hora."
      );


      hourDisplay?.focus();


      return false;
    }


    const selectedDate =
      new Date(value);


    if (
      Number.isNaN(
        selectedDate.getTime()
      )
    ) {

      showError(
        "Ingresá una fecha válida."
      );


      hourDisplay?.focus();


      return false;
    }


    if (
      selectedDate.getTime() <=
      Date.now()
    ) {

      showError(
        "La fecha del evento debe ser futura."
      );


      hourDisplay?.focus();


      return false;
    }


    return true;
  }


  /* ========================================
     VALIDAR PANTALLA ACTUAL
  ======================================== */

  function validateCurrentStep() {

    switch (currentStep) {

      case 0:

        return validateNombre();


      case 1:

        return (
          validateUbicacion() &&
          validateFecha()
        );


      case 2:

        return validateImagen();



      default:

        return false;
    }
  }


  /* ========================================
     DATOS DEL FORMULARIO
  ======================================== */

  function getFormData() {

    return {

      nombre:
        app
          .querySelector(
            "#create-nombre"
          )
          .value
          .trim(),


      imagen:
        app
          .querySelector(
            "#create-imagen"
          )
          .files?.[0],


      ubicacion:
        app
          .querySelector(
            "#create-ubicacion"
          )
          .value
          .trim(),


      fecha:
        app
          .querySelector(
            "#create-fecha-picker"
          )
          ?.dataset
          .value || ""
    };
  }


  /* ========================================
     PUBLICAR EVENTO
  ======================================== */

  async function publishEvent() {

    let imageUploaded = false;
    let insertStarted = false;

    if (
      isPublishing
    ) {
      return;
    }


    isPublishing =
      true;


    nextButton.disabled =
      true;
    imageInput.disabled = true;


    backButton.disabled =
      true;


    nextButton.textContent =
      "Publicando...";


    clearError();


    let imagePath =
      null;


    try {

      const {
        nombre,
        imagen,
        ubicacion,
        fecha
      } =
        getFormData();


      /* ========================================
         USUARIO
      ======================================== */

      const {
        data: { user },
        error: authError
      } =
        await supabase.auth.getUser();


      if (authError) {
        throw authError;
      }


      if (!user) {

        throw new Error(
          "Tenés que iniciar sesión para publicar."
        );
      }


      /* ========================================
         SUBIR IMAGEN
      ======================================== */

      const extension =
        imagen.name
          .split(".")
          .pop() ||
        "jpg";


      imagePath =
        `${user.id}/${crypto.randomUUID()}.${extension}`;


      const {
        error: uploadError
      } =
        await supabase.storage
          .from("eventos")
          .upload(
            imagePath,
            imagen,
            {
              upsert: false,
              contentType:
                imagen.type ||
                undefined
            }
          );


      if (uploadError) {
        throw uploadError;
      }

      imageUploaded = true;


      /* ========================================
         URL PÚBLICA
      ======================================== */

      const {
        data: publicUrlData
      } =
        supabase.storage
          .from("eventos")
          .getPublicUrl(
            imagePath
          );


      const imagenUrl =
        publicUrlData.publicUrl;

      insertStarted = true;
      publicationUnconfirmed = true;
      saveDraft();


      /* ========================================
         CREAR EVENTO
      ======================================== */

      const {
        data: evento,
        error: insertError,
        status: insertStatus
      } =
        await supabase
          .from("Eventos")
          .insert({
            nombre,
            imagen: imagenUrl,
            ubicacion,
            fecha: new Date(fecha).toISOString(),
            "ID usuario": user.id
          })
          .select("id")
          .single();


      if (insertError) {
        if (insertStatus >= 400 && insertStatus < 500 && insertStatus !== 408) {
          insertStarted = false;
        }
        throw insertError;
      }


      if (
        !evento?.id
      ) {

        throw new Error(
          "No se pudo obtener el ID del evento."
        );
      }


      /* ========================================
         HOME
      ======================================== */

      void registrarEvento("published", { interfaz: "create_image" });
      clearDraft();
      navigate("home");


    } catch (error) {

      console.error(
        "Error al publicar el evento:",
        error
      );


      /*
       * Si la imagen ya fue subida pero algo
       * posterior falló, la eliminamos.
       */

      if (
        imageUploaded &&
        !insertStarted
      ) {
        try {
          const { error: cleanupError } = await supabase.storage
            .from("eventos")
            .remove([imagePath]);
          if (cleanupError) throw cleanupError;
        } catch (cleanupError) {
          console.error("Error al retirar la imagen sin publicar:", cleanupError);
        }
      }


      publicationUnconfirmed = insertStarted;
      checkButton.hidden = !publicationUnconfirmed;
      showError(
        insertStarted
          ? "No pudimos confirmar la publicación. Revisá Mis eventos antes de intentar de nuevo."
          : "No se pudo publicar el evento. Volvé a intentarlo."
      );


    } finally {

      isPublishing = false;
      if (form.isConnected) renderStep();
    }
  }


  /* ========================================
     FLECHA VOLVER
  ======================================== */

  backButton.addEventListener(
    "click",
    () => {

      if (isPublishing || publicationUnconfirmed) {
        return;
      }


      void registrarEvento("back_click", { interfaz: analyticsSteps[currentStep] });
      if (currentStep === 0) {
        navigate("home");
        return;
      }

      currentStep--;
      clearError();


      renderStep();
    }
  );


  /* ========================================
     CONTINUAR / PUBLICAR
  ======================================== */

  form.addEventListener(
    "submit",
    async (event) => {
      event.preventDefault();

      if (isPublishing || publicationUnconfirmed) {
        return;
      }


      clearError();


      void registrarEvento("submit_attempt", { interfaz: analyticsSteps[currentStep] });
      if (
        !validateCurrentStep()
      ) {
        return;
      }


      if (
        currentStep <
        totalSteps - 1
      ) {

        currentStep++;

        renderStep();

        return;
      }

      if (new Date(getFormData().fecha).getTime() <= Date.now()) {
        currentStep = 1;
        renderStep();
        validateFecha();
        return;
      }

      await publishEvent();
    }
  );


  /* ========================================
     INICIAR
  ======================================== */

  renderStep();

  if (publicationUnconfirmed) {
    checkButton.hidden = false;
    restartButton.hidden = !publicationReviewed;
    showError("No pudimos confirmar la publicación. Revisá Mis eventos antes de intentar de nuevo.");
  } else if (dateExpired) {
    showError("La fecha del borrador ya pasó. Elegí una nueva fecha.");
  } else if (currentStep === 2) {
    note.textContent = "Recuperamos tu borrador. Volvé a seleccionar la imagen.";
    note.hidden = false;
  }

  return () => {
    visualViewport?.removeEventListener("resize", updateKeyboardPosition);
    visualViewport?.removeEventListener("scroll", updateKeyboardPosition);
    window.removeEventListener("resize", updateKeyboardPosition);
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
  };
}
