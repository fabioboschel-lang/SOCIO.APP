export function estructuraGestion(titulo, campos, { entradas = false } = {}) {
  return `
    <main class="create-view gestion-view">
      <div class="gestion-shell${entradas ? " gestion-shell-entradas" : ""}">
        <div class="gestion-top">
          <button type="button" class="gestion-back" id="gestion-back"><span aria-hidden="true">←</span> Mis eventos</button>
          <span>PassFlow</span>
        </div>
        <header class="gestion-header">
          <p id="gestion-evento" hidden></p>
          <h1>${titulo}</h1>
        </header>
        ${campos}
        <div class="gestion-actions">
          <p id="gestion-error" class="gestion-message" role="alert" hidden></p>
          <p id="gestion-confirmacion" class="gestion-confirmacion" role="status"></p>
          <button type="button" class="gestion-save" id="gestion-save" disabled>Cargando…</button>
        </div>
      </div>
    </main>
  `;
}

export function mostrarNombreEvento(app, nombre) {
  const encabezado = app.querySelector("#gestion-evento");
  encabezado.textContent = nombre?.trim() || "Evento sin nombre";
  encabezado.hidden = false;
}
