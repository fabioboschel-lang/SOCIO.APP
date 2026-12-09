import { botones, encuadres, fuentes, plantillas } from "../vista-evento/apariencia.js";

const crearOpciones = opciones => Object.entries(opciones).map(([valor, nombre]) =>
  `<option value="${valor}">${nombre}</option>`
).join("");

export const maxDescripcion = 1200;

export const edicionHTML = `
  <section id="edicionContainer" class="m2m-panel" aria-labelledby="m2m-titulo">
    <header class="m2m-intro">
      <p id="m2m-nombre"></p>
      <h1 id="m2m-titulo">Apariencia</h1>
    </header>
    <form id="m2m-form">
      <fieldset disabled>
        <legend>Portada</legend>
        <div class="m2m-portada">
          <img id="m2m-portada-mini" alt="" hidden>
          <label class="m2m-portada-control">
            <span class="m2m-secundario">Cambiar portada</span>
            <input id="m2m-portada" type="file" accept="image/*" aria-describedby="m2m-portada-nota">
          </label>
        </div>
        <p class="m2m-aviso" id="m2m-portada-nota" aria-live="polite">Elegí una imagen de hasta 10 MB.</p>
      </fieldset>
      <fieldset disabled>
        <legend>Descripción del evento</legend>
        <label class="m2m-campo" for="m2m-descripcion">Sobre el evento <span>(opcional)</span></label>
        <textarea id="m2m-descripcion" name="descripcion" rows="4" maxlength="${maxDescripcion}"
          aria-describedby="m2m-descripcion-ayuda m2m-descripcion-longitud"></textarea>
        <div class="m2m-descripcion-meta">
          <p id="m2m-descripcion-ayuda">Se muestra debajo de Entradas.</p>
          <span id="m2m-descripcion-longitud">0 / ${maxDescripcion}</span>
        </div>
      </fieldset>
      <fieldset disabled>
        <legend>Planilla</legend>
        <div class="m2m-planillas">
          ${Object.entries(plantillas).map(([clave, { nombre, enfoque }]) => `
            <label class="m2m-opcion">
              <input name="planilla" type="radio" value="${clave}">
              <span class="m2m-mini m2m-mini-${clave}" aria-hidden="true"><span hidden><img alt=""></span><i></i></span>
              <span class="m2m-planilla-nombre"><strong>${nombre}</strong><small>${enfoque}</small></span>
            </label>
          `).join("")}
        </div>
      </fieldset>
      <fieldset disabled>
        <legend>Color y tipografía</legend>
        <div class="m2m-colores">
          <label for="m2m-fondo">Fondo</label>
          <output for="m2m-fondo" id="m2m-codigo-fondo"></output>
          <input type="color" id="m2m-fondo" name="fondo">
          <label for="m2m-acento">Acento</label>
          <output for="m2m-acento" id="m2m-codigo-acento"></output>
          <input type="color" id="m2m-acento" name="acento" data-ampliado disabled>
        </div>
        <label for="m2m-fuente" class="m2m-campo">Tipografía</label>
        <select id="m2m-fuente" name="fuente">${crearOpciones(fuentes)}</select>
      </fieldset>
      <fieldset disabled>
        <legend>Encuadre y compra</legend>
        <label for="m2m-encuadre" class="m2m-campo">Encuadre de la imagen</label>
        <select id="m2m-encuadre" name="encuadre" data-ampliado disabled>${crearOpciones(encuadres)}</select>
        <label for="m2m-boton" class="m2m-campo">Texto del botón de compra</label>
        <select id="m2m-boton" name="boton" data-ampliado disabled>
          ${botones.map(boton => `<option>${boton}</option>`).join("")}
        </select>
        <p class="m2m-aviso" id="m2m-compatibilidad" hidden>Este entorno todavía no admite guardar acento, encuadre ni texto del botón.</p>
      </fieldset>
      <div class="m2m-acciones">
        <p id="m2m-save-status" class="m2m-aviso" role="status">Cargando configuración…</p>
        <button id="m2m-reintentar" type="button" class="m2m-secundario" hidden>Volver a intentar</button>
        <div class="m2m-botones">
          <button id="restaurarEdicion" type="button" class="m2m-secundario" disabled>Restaurar</button>
          <button id="guardarEdicion" type="submit" class="m2m-primario" disabled>Guardar cambios</button>
        </div>
      </div>
    </form>
  </section>
`;

export const visualizacionHTML = `
  <section id="visualizacionContainer" class="m2m-lienzo" aria-labelledby="m2m-titulo-previa">
    <h2 id="m2m-titulo-previa">Vista previa móvil</h2>
    <div class="m2m-marco"></div>
  </section>
`;
