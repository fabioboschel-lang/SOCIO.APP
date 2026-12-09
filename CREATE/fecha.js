import { registrarEvento } from "../analytics.js";
export const fechahtml = `

  <div class="create-field">

    <label id="create-fecha-label">¿Cuándo se realiza?</label>

    <p id="create-fecha-hint" class="create-field-hint">
      Usá las flechas o deslizá cada columna.
    </p>

    <div
      id="create-fecha-picker"
      class="create-fecha-picker"
      role="group"
      aria-labelledby="create-fecha-label"
      aria-describedby="create-fecha-hint"
    >

      <div class="create-fecha-column" data-type="hour">
        <button class="create-fecha-neighbor create-fecha-prev" type="button" aria-label="Anterior hora"><span id="create-fecha-hour-prev" aria-hidden="true"></span></button>
        <div
          id="create-fecha-hour"
          class="create-fecha-display"
          tabindex="0"
          role="spinbutton"
          aria-label="Hora. Usá las flechas arriba y abajo para cambiarla"
        ></div>
        <button class="create-fecha-neighbor create-fecha-next" type="button" aria-label="Siguiente hora"><span id="create-fecha-hour-next" aria-hidden="true"></span></button>
      </div>

      <div class="create-fecha-column" data-type="day">
        <button class="create-fecha-neighbor create-fecha-prev" type="button" aria-label="Anterior día"><span id="create-fecha-day-prev" aria-hidden="true"></span></button>
        <div
          id="create-fecha-day"
          class="create-fecha-display"
          tabindex="0"
          role="spinbutton"
          aria-label="Día. Usá las flechas arriba y abajo para cambiarlo"
        ></div>
        <button class="create-fecha-neighbor create-fecha-next" type="button" aria-label="Siguiente día"><span id="create-fecha-day-next" aria-hidden="true"></span></button>
      </div>

      <div class="create-fecha-column" data-type="month">
        <button class="create-fecha-neighbor create-fecha-prev" type="button" aria-label="Anterior mes"><span id="create-fecha-month-prev" aria-hidden="true"></span></button>
        <div
          id="create-fecha-month"
          class="create-fecha-display"
          tabindex="0"
          role="spinbutton"
          aria-label="Mes. Usá las flechas arriba y abajo para cambiarlo"
        ></div>
        <button class="create-fecha-neighbor create-fecha-next" type="button" aria-label="Siguiente mes"><span id="create-fecha-month-next" aria-hidden="true"></span></button>
      </div>

    </div>

    <div class="create-fecha-units" aria-hidden="true">
      <span>HORA</span>
      <span>DÍA</span>
      <span>MES</span>
    </div>

    <p id="create-fecha-year" class="create-fecha-year" aria-live="polite"></p>

  </div>

`;


const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre"
];


export function initFecha(initialValue, { permitirPasadas = false, registrarCambios = true } = {}) {
  const registrarCambio = (nombre) => {
    if (registrarCambios) void registrarEvento(nombre, { interfaz: "create_schedule" });
  };

  const picker = document.querySelector("#create-fecha-picker");
  const hourDisplay = document.querySelector("#create-fecha-hour");
  const dayDisplay = document.querySelector("#create-fecha-day");
  const monthDisplay = document.querySelector("#create-fecha-month");
  const yearDisplay = document.querySelector("#create-fecha-year");

  const hourPrev = document.querySelector("#create-fecha-hour-prev");
  const hourNext = document.querySelector("#create-fecha-hour-next");
  const dayPrev = document.querySelector("#create-fecha-day-prev");
  const dayNext = document.querySelector("#create-fecha-day-next");
  const monthPrev = document.querySelector("#create-fecha-month-prev");
  const monthNext = document.querySelector("#create-fecha-month-next");

  if (
    !picker ||
    !hourDisplay ||
    !dayDisplay ||
    !monthDisplay ||
    !yearDisplay ||
    !hourPrev ||
    !hourNext ||
    !dayPrev ||
    !dayNext ||
    !monthPrev ||
    !monthNext
  ) {
    return;
  }

  if (picker.dataset.initialized === "true") {
    return;
  }

  picker.dataset.initialized = "true";


  /* FECHA ACTUAL Y HORA INICIAL */

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDay = now.getDate();

  const roundedDate = new Date(now);
  roundedDate.setMinutes(Math.floor(now.getMinutes() / 30) * 30 + 30, 0, 0);
  const draftDate = new Date(initialValue || "");
  const initialDate = !Number.isNaN(draftDate.getTime()) && (permitirPasadas || draftDate > now)
    ? draftDate : roundedDate;

  const resumenFecha = new Intl.DateTimeFormat("es-AR", {
    dateStyle: "long", timeStyle: "short", hourCycle: "h23"
  });

  let selectedHour = initialDate.getHours();
  let selectedMinute = initialDate.getMinutes();
  let selectedDay = initialDate.getDate();
  let selectedMonth = initialDate.getMonth();
  let selectedYear = initialDate.getFullYear();


  /* UTILIDADES DE FECHA */

  function daysInMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
  }

  function getMinimumDay(month, year) {
    if (!permitirPasadas && year === currentYear && month === currentMonth) {
      return currentDay;
    }

    return 1;
  }

  function clampDay() {
    const minimumDay = getMinimumDay(selectedMonth, selectedYear);
    const maximumDay = daysInMonth(selectedYear, selectedMonth);

    selectedDay = Math.max(
      minimumDay,
      Math.min(selectedDay, maximumDay)
    );
  }

  function formatHour(hour, minute) {
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }

  function getHourValue(offset) {
    const totalMinutes =
      (selectedHour * 60 + selectedMinute + offset * 30 + 1440) % 1440;

    return formatHour(
      Math.floor(totalMinutes / 60),
      totalMinutes % 60
    );
  }

  function getDayValue(offset) {
    const minimumDay = getMinimumDay(selectedMonth, selectedYear);
    const maximumDay = daysInMonth(selectedYear, selectedMonth);
    let value = selectedDay + offset;

    if (value > maximumDay) value = minimumDay;
    if (value < minimumDay) value = maximumDay;

    return String(value);
  }

  function getMonthValue(offset) {
    let month = selectedMonth + offset;

    if (month < 0) month = 11;
    if (month > 11) month = 0;

    return MONTH_NAMES[month];
  }


  /* GUARDAR FECHA COMPLETA */

  function updateFechaValue() {
    const month = String(selectedMonth + 1).padStart(2, "0");
    const day = String(selectedDay).padStart(2, "0");
    const hour = String(selectedHour).padStart(2, "0");
    const minute = String(selectedMinute).padStart(2, "0");

    picker.dataset.value =
      `${selectedYear}-${month}-${day}T${hour}:${minute}`;

    picker.dispatchEvent(new Event("change", { bubbles: true }));
  }


  /* ANIMACIÓN DEL VALOR SELECCIONADO */

  function animateChange(element, direction) {
    element.classList.remove("is-changing-next", "is-changing-prev");
    void element.offsetWidth;
    element.classList.add(
      direction > 0 ? "is-changing-next" : "is-changing-prev"
    );

    window.setTimeout(() => {
      element.classList.remove("is-changing-next", "is-changing-prev");
    }, 180);
  }


  /* ACTUALIZAR LAS TRES RUEDAS */

  function renderAll(changedType = null, direction = 1) {
    hourDisplay.textContent = formatHour(selectedHour, selectedMinute);
    hourPrev.textContent = getHourValue(-1);
    hourNext.textContent = getHourValue(1);

    dayDisplay.textContent = String(selectedDay);
    dayPrev.textContent = getDayValue(-1);
    dayNext.textContent = getDayValue(1);

    monthDisplay.textContent = MONTH_NAMES[selectedMonth];
    monthPrev.textContent = getMonthValue(-1);
    monthNext.textContent = getMonthValue(1);

    yearDisplay.textContent = resumenFecha.format(
      new Date(selectedYear, selectedMonth, selectedDay, selectedHour, selectedMinute)
    );

    for (const [element, value, min, max] of [
      [hourDisplay, selectedHour * 60 + selectedMinute, 0, 1439],
      [dayDisplay, selectedDay, getMinimumDay(selectedMonth, selectedYear), daysInMonth(selectedYear, selectedMonth)],
      [monthDisplay, selectedMonth + 1, !permitirPasadas && selectedYear === currentYear ? currentMonth + 1 : 1, 12]
    ]) {
      element.setAttribute("aria-valuenow", String(value));
      element.setAttribute("aria-valuemin", String(min));
      element.setAttribute("aria-valuemax", String(max));
    }

    hourDisplay.setAttribute("aria-valuetext", hourDisplay.textContent);
    dayDisplay.setAttribute("aria-valuetext", dayDisplay.textContent);
    monthDisplay.setAttribute("aria-valuetext", monthDisplay.textContent);

    if (changedType === "hour") animateChange(hourDisplay, direction);
    if (changedType === "day") animateChange(dayDisplay, direction);
    if (changedType === "month") animateChange(monthDisplay, direction);

    updateFechaValue();
  }


  /* CAMBIAR HORA */

  function changeHour(direction) {
    registrarCambio("hour_changed");
    let totalMinutes =
      selectedHour * 60 + selectedMinute + direction * 30;

    totalMinutes = (totalMinutes + 1440) % 1440;

    selectedHour = Math.floor(totalMinutes / 60);
    selectedMinute = totalMinutes % 60;

    renderAll("hour", direction);
  }


  /* CAMBIAR DÍA */

  function changeDay(direction) {
    registrarCambio("day_changed");
    const minimumDay = getMinimumDay(selectedMonth, selectedYear);
    const maximumDay = daysInMonth(selectedYear, selectedMonth);

    let nextDay = selectedDay + direction;

    if (nextDay > maximumDay) nextDay = minimumDay;
    if (nextDay < minimumDay) nextDay = maximumDay;

    selectedDay = nextDay;

    renderAll("day", direction);
  }


  /* CAMBIAR MES Y AÑO */

  function changeMonth(direction) {
    registrarCambio("month_changed");
    let nextMonth = selectedMonth + direction;
    let nextYear = selectedYear;

    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear--;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear++;
    }

    if (
      !permitirPasadas && (nextYear < currentYear ||
      (nextYear === currentYear && nextMonth < currentMonth))
    ) {
      return;
    }

    selectedMonth = nextMonth;
    selectedYear = nextYear;

    clampDay();
    renderAll("month", direction);
  }


  /* DESLIZAMIENTO VERTICAL */

  function setupContinuousSwipe(element, onNext, onPrev, analyticsEvent) {
    let lastY = 0;
    let accumulatedDistance = 0;
    let pointerActive = false;

    const pixelsPerStep = 24;

    element.addEventListener("pointerdown", event => {
      if (event.target.closest("button")) return;
      pointerActive = true;
      lastY = event.clientY;
      accumulatedDistance = 0;

      try {
        element.setPointerCapture(event.pointerId);
      } catch {}
    });

    element.addEventListener("pointermove", event => {
      if (!pointerActive) return;

      const movement = lastY - event.clientY;
      lastY = event.clientY;
      accumulatedDistance += movement;
      if (Math.abs(accumulatedDistance) >= pixelsPerStep) {
        registrarCambio(analyticsEvent);
      }

      while (accumulatedDistance >= pixelsPerStep) {
        onNext();
        accumulatedDistance -= pixelsPerStep;
      }

      while (accumulatedDistance <= -pixelsPerStep) {
        onPrev();
        accumulatedDistance += pixelsPerStep;
      }
    });

    function stopPointer(event) {
      pointerActive = false;
      accumulatedDistance = 0;

      try {
        if (event?.pointerId !== undefined && element.hasPointerCapture(event.pointerId)) {
          element.releasePointerCapture(event.pointerId);
        }
      } catch {}
    }

    element.addEventListener("pointerup", stopPointer);
    element.addEventListener("pointercancel", stopPointer);
    element.addEventListener("lostpointercapture", () => {
      pointerActive = false;
      accumulatedDistance = 0;
    });
  }

  const hourColumn = picker.querySelector('[data-type="hour"]');
  const dayColumn = picker.querySelector('[data-type="day"]');
  const monthColumn = picker.querySelector('[data-type="month"]');

  setupContinuousSwipe(
    hourColumn,
    () => changeHour(1),
    () => changeHour(-1),
    "hour_swiped"
  );

  setupContinuousSwipe(
    dayColumn,
    () => changeDay(1),
    () => changeDay(-1),
    "day_swiped"
  );

  setupContinuousSwipe(
    monthColumn,
    () => changeMonth(1),
    () => changeMonth(-1),
    "month_swiped"
  );


  for (const [column, cambiar] of [[hourColumn, changeHour], [dayColumn, changeDay], [monthColumn, changeMonth]]) {
    column.querySelector(".create-fecha-prev").addEventListener("click", () => cambiar(-1));
    column.querySelector(".create-fecha-next").addEventListener("click", () => cambiar(1));
  }

  /* TECLADO */

  function setupKeyboard(element, onNext, onPrev) {
    element.addEventListener("keydown", event => {
      if (event.key === "ArrowUp") {
        event.preventDefault();
        onNext();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        onPrev();
      }
    });
  }

  setupKeyboard(hourDisplay, () => changeHour(1), () => changeHour(-1));
  setupKeyboard(dayDisplay, () => changeDay(1), () => changeDay(-1));
  setupKeyboard(monthDisplay, () => changeMonth(1), () => changeMonth(-1));


  /* INICIALIZAR */

  clampDay();
  renderAll();
}
