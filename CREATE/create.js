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
    <main class="create-view create-flow">
      <div class="create-shell">
        <div class="create-top">
          <button type="button" id="create-back" class="create-back">
            <span aria-hidden="true">←</span> <span id="create-back-label">Volver</span>
          </button>
          <span>PassFlow</span>
        </div>

        <ol class="create-stages" aria-label="Pasos para publicar">
          <li>Nombre</li><li>Fecha y lugar</li><li>Portada</li>
        </ol>

        <header class="create-header">
          <p id="create-step-number"></p>
          <h1 tabindex="-1"></h1>
          <p id="create-step-hint"></p>
        </header>

        <form id="create-form" novalidate>
          <div id="create-steps">
            <div id="create-nombre-step" class="create-step" hidden>${nombrehtml}</div>
            <div id="create-ubicacion-fecha-step" class="create-step" hidden>${ubicacionhtml}${fechahtml}</div>
            <div id="create-imagen-step" class="create-step" hidden>${imagenhtml}</div>
          </div>
          <aside class="create-review" aria-labelledby="create-review-heading">
            <h2 id="create-review-heading">Tu evento</h2>
            <p id="create-review-name"></p>
            <p id="create-review-date"></p>
            <p id="create-review-location"></p>
          </aside>
          <div class="create-actions">
            <p id="create-error" class="create-error" role="alert" hidden></p>
            <p id="create-note" role="status" hidden></p>
            <button type="submit" id="create-next" class="create-btn create-btn-primary">Continuar</button>
            <button type="button" id="create-check" class="create-btn create-btn-primary" hidden>Ver mis eventos</button>
            <button type="button" id="create-restart" class="create-btn create-btn-secondary" hidden>Empezar otro evento</button>
          </div>
        </form>
      </div>
    </main>
  `;

  const form =
    app.querySelector("#create-form");


  const backButton =
    app.querySelector("#create-back");


  const nextButton =
    app.querySelector("#create-next");



  const stepNumber =
    app.querySelector("#create-step-number");


  const screen = form.closest(".create-flow");
  const heading = screen.querySelector("h1");
  const hint = screen.querySelector("#create-step-hint");
  const stages = screen.querySelectorAll(".create-stages li");
  const imageName = screen.querySelector("#create-image-filename");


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
    if (event.target === nameInput || event.target === locationInput) {
      clearError();
      updateReview();
      saveDraft();
    }
  });
  datePicker.addEventListener("change", () => {
    clearError();
    updateReview();
    saveDraft();
  });

  function updateReview() {
    screen.querySelector("#create-review-name").textContent = nameInput.value.trim() || "Evento sin nombre";
    screen.querySelector("#create-review-location").textContent = locationInput.value.trim() || "Lugar por definir";
    const fecha = new Date(datePicker.dataset.value);
    screen.querySelector("#create-review-date").textContent = currentStep > 0 && !Number.isNaN(fecha.getTime())
      ? new Intl.DateTimeFormat("es-AR", { dateStyle: "long", timeStyle: "short" }).format(fecha)
      : "Fecha por definir";
  }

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
        clearError();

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

          imagePreview.removeAttribute("src");
          imageName.textContent = "";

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


        imagePreview.src = imagePreviewUrl;
        imageName.textContent = file.name;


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


  function marcarError(input, mensaje) {
    showError(mensaje);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-errormessage", "create-error");
    input.focus();
    return false;
  }

  function clearError() {
    const invalid = form.querySelector('[aria-invalid="true"]');
    invalid?.removeAttribute("aria-invalid");
    invalid?.removeAttribute("aria-errormessage");

    errorMessage.textContent =
      "";

    errorMessage.hidden =
      true;
  }


  /* ========================================
     MOSTRAR PANTALLA ACTUAL
  ======================================== */

  const contenidos = [
    ["Dale un nombre a tu evento", "Es el nombre que verá el público."],
    ["Elegí cuándo y dónde", ""],
    ["Sumá una portada", "Revisá los datos de tu evento antes de publicar."]
  ];

  function renderStep(enfocar = false) {
    void registrarEvento("view", { interfaz: analyticsSteps[currentStep] });
    screen.dataset.step = String(currentStep);
    stepElements.forEach((section, index) => { section.hidden = index !== currentStep; });
    stages.forEach((stage, index) => {
      stage.toggleAttribute("data-completo", index < currentStep);
      if (index === currentStep) stage.setAttribute("aria-current", "step");
      else stage.removeAttribute("aria-current");
    });

    const [title, description] = contenidos[currentStep];
    heading.textContent = title;
    hint.textContent = description;
    stepNumber.textContent = `Paso ${currentStep + 1} de ${totalSteps}`;
    screen.querySelector("#create-back-label").textContent = currentStep === 0 ? "Mis eventos" : "Atrás";
    nextButton.textContent = currentStep === totalSteps - 1 ? "Publicar evento" : "Continuar";

    nextButton.disabled = isPublishing || publicationUnconfirmed;
    backButton.disabled = isPublishing || publicationUnconfirmed;
    imageInput.disabled = isPublishing || publicationUnconfirmed;
    nextButton.hidden = publicationUnconfirmed;
    updateReview();
    saveDraft();
    if (enfocar) {
      heading.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  function validateNombre() {
    return nameInput.value.trim().length >= 3 ||
      marcarError(nameInput, "Ingresá un nombre de al menos 3 caracteres.");
  }

  function validateImagen() {
    const file = imageInput.files?.[0];
    if (!file) return marcarError(imageInput, "Seleccioná una imagen para el evento.");
    if (!file.type.startsWith("image/")) return marcarError(imageInput, "El archivo debe ser una imagen.");
    if (file.size > 10 * 1024 * 1024) return marcarError(imageInput, "La imagen no puede superar los 10 MB.");
    return true;
  }

  function validateUbicacion() {
    return Boolean(locationInput.value.trim()) ||
      marcarError(locationInput, "Ingresá la ubicación del evento.");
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


      renderStep(true);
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

        renderStep(true);

        return;
      }

      if (new Date(getFormData().fecha).getTime() <= Date.now()) {
        currentStep = 1;
        renderStep(true);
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
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
  };
}
