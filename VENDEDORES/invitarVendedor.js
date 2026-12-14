import { PORTAL_VENDEDORES } from "./config.js";
import { formularioPerfil } from "./perfil.js";
import { invitar } from "./servicioVendedores.js";
import { aviso, boton, enfocar, fecha, medir, nodo, pantalla } from "./vista.js";

export function InvitarVendedor(app, contexto, navigate) {
  const { eventoId, id } = contexto;
  const volver = eventoId
    ? boton("Volver al evento", () => navigate("vendedores-evento", { eventoId }))
    : boton("Volver a Vendedores", () => navigate("vendedores"));
  const contenido = pantalla(app, id ? "Invitación" : "Añadir vendedor", volver);

  if (id) {
    void generar(id);
  } else {
    const formulario = formularioPerfil(null, nuevo => {
      const titulo = app.querySelector(".home-title");
      titulo.textContent = "Vendedor creado";
      enfocar(titulo);
      void generar(nuevo);
    });
    contenido.append(nodo("section", "event-card", formulario));
  }

  // Separar creación e invitación. Cada reintento genera un código para el mismo perfil.
  async function generar(vendedor) {
    const administrar = boton("Administrar vendedor",
      () => navigate("vendedor-detalle", { id: vendedor, eventoId }));
    contenido.replaceChildren(aviso("Generando invitación…"));
    try {
      const invitacion = await invitar(vendedor);
      if (!contenido.isConnected) return;
      if (!invitacion?.codigo || !invitacion.vence) throw new Error();
      medir("invite_generated");
      contenido.replaceChildren(opcionesCompartir(invitacion), administrar);
    } catch {
      if (!contenido.isConnected) return;
      contenido.replaceChildren(nodo("section", "event-card",
        aviso("El perfil ya existe. No pudimos confirmar la invitación. Al reintentar se invalida cualquier código anterior.", "alert"),
        boton("Reintentar", () => generar(vendedor), "vd-principal"), administrar));
    }
  }
}

function opcionesCompartir({ codigo, vence }) {
  const enlace = `${PORTAL_VENDEDORES}#/vincular/${encodeURIComponent(codigo)}`;
  const mensaje = "Te invité a vender entradas para mis eventos en Passflow. Iniciá sesión y vinculá tu cuenta con este enlace: " + enlace;
  const estado = aviso("");
  const visible = nodo("code", "vd-codigo", codigo);
  visible.id = "codigo-vinculacion";
  const url = nodo("input");
  url.readOnly = true;
  url.value = enlace;
  url.addEventListener("click", () => url.select());

  async function copiar(valor, texto) {
    try {
      await navigator.clipboard.writeText(valor);
      estado.textContent = texto;
    } catch {
      if (valor === enlace) {
        url.focus();
        url.select();
      } else {
        window.getSelection()?.selectAllChildren(visible);
      }
      estado.textContent = "No pudimos usar el portapapeles. Copiá el texto seleccionado.";
    }
  }

  const acciones = nodo("div", "vd-acciones",
    boton("Copiar código", () => copiar(codigo, "Código copiado.")),
    boton("Copiar enlace", () => copiar(enlace, "Enlace copiado.")),
    boton("Compartir por WhatsApp", () => {
      medir("invite_share_click");
      window.open("https://wa.me/?text=" + encodeURIComponent(mensaje), "_blank", "noopener,noreferrer");
    }, "vd-principal"));
  if (navigator.share) {
    acciones.append(boton("Compartir", async () => {
      medir("invite_share_click");
      try {
        await navigator.share({ text: mensaje });
      } catch (error) {
        if (error.name !== "AbortError") estado.textContent = "Copiá el enlace para compartirlo.";
      }
    }));
  }
  return nodo("section", "event-card",
    nodo("h2", "", "Invitá a vincular la cuenta"),
    nodo("p", "vd-nota", `Compartí este código solo con el vendedor. Es de un solo uso y vence el ${fecha(vence)}. Si salís de la pantalla, podés generar otro desde su perfil.`),
    visible, nodo("label", "", "Enlace de vinculación", url), acciones, estado);
}
