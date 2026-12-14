import { registrarEvento } from "../analytics.js";
import { NavigateUX } from "../NAVIGATEUX/navigateUX.js";

export function medir(evento) {
  void registrarEvento(evento, { interfaz: "vendedores" });
}

// append trata los nombres, importes y referencias de la base como texto.
export function nodo(tag, clase = "", ...contenido) {
  const elemento = document.createElement(tag);
  if (clase) elemento.className = clase;
  elemento.append(...contenido);
  return elemento;
}

export function boton(texto, accion, clase = "") {
  const control = nodo("button", clase, texto);
  control.type = "button";
  control.addEventListener("click", accion);
  return control;
}

export function fecha(valor) {
  if (!valor) return "Fecha sin definir";
  return new Date(valor).toLocaleString("es-AR", {
    dateStyle: "medium", timeStyle: "short", hourCycle: "h23"
  });
}

export function metricas(pares) {
  const lista = nodo("dl", "vd-metricas");
  for (const [rotulo, valor] of pares) {
    lista.append(nodo("div", "", nodo("dt", "", rotulo), nodo("dd", "", String(valor))));
  }
  return lista;
}

export function enfocar(titulo) {
  titulo.tabIndex = -1;
  titulo.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

export function pantalla(app, titulo, volver) {
  const encabezado = nodo("h1", "home-title", titulo);
  const cabecera = nodo("header", "home-header", nodo("p", "home-brand", "PassFlow"), encabezado);
  const contenido = nodo("div", "events-container");
  app.replaceChildren(nodo("main", "home-view vendedores", cabecera, contenido));
  if (volver) cabecera.append(volver);
  NavigateUX(app, "vendedores");
  enfocar(encabezado);
  return contenido;
}

export function aviso(mensaje, tipo = "status") {
  const texto = nodo("p", "vd-aviso", mensaje);
  texto.setAttribute("role", tipo);
  return texto;
}

export async function cargar(contenido, consultar, mostrar) {
  contenido.replaceChildren(aviso("Cargando…"));
  try {
    const datos = await consultar();
    if (!contenido.isConnected) return;
    contenido.replaceChildren();
    mostrar(datos);
  } catch {
    if (!contenido.isConnected) return;
    const retry = boton("Reintentar", () => cargar(contenido, consultar, mostrar));
    contenido.replaceChildren(nodo("section", "event-card",
      aviso("No se pudieron cargar los datos. Revisá tu conexión y tu sesión.", "alert"), retry));
  }
}

export function enviar(formulario, texto, guardar) {
  const estado = aviso("", "alert");
  const confirmar = nodo("button", "vd-principal", texto);
  confirmar.type = "submit";
  formulario.append(estado, confirmar);
  formulario.addEventListener("submit", async event => {
    event.preventDefault();
    if (confirmar.disabled) return;
    confirmar.disabled = true;
    confirmar.textContent = "Guardando…";
    estado.textContent = "";
    try {
      await guardar();
    } catch (error) {
      estado.textContent = error?.mensajePublico || "No pudimos confirmar la operación. Volvé a intentarlo.";
    } finally {
      confirmar.disabled = false;
      confirmar.textContent = texto;
    }
  });
}

export function estados(perfil) {
  return nodo("div", "vd-estados",
    nodo("span", "vd-estado", perfil.vinculado ? "Cuenta vinculada" : "Pendiente de vinculación"),
    nodo("span", perfil.activo ? "vd-estado vd-activo" : "vd-estado", perfil.activo ? "Activo" : "Suspendido"));
}

export function nombreRequerido(valor = "") {
  const campo = nodo("input");
  campo.type = "text";
  campo.value = valor;
  campo.required = true;
  campo.maxLength = 80;
  campo.addEventListener("input", () => {
    campo.setCustomValidity(campo.value.trim() ? "" : "Ingresá un nombre.");
  });
  return campo;
}
