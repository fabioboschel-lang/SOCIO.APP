import { supabase } from "../supabase.js";

async function rpc(nombre, parametros) {
  // El backend resuelve al organizador desde auth.uid(). No enviar identificadores de cuenta.
  const { data, error } = await supabase.rpc(nombre, parametros);
  if (error) {
    // Únicamente errores de validación preparados por las RPC. No registrar invitaciones.
    const fallo = new Error("No se pudo confirmar la operación.");
    const prefijo = "Vendedores: ";
    if (error.code === "P0001" && error.message?.startsWith(prefijo)) {
      fallo.mensajePublico = error.message.slice(prefijo.length);
    }
    throw fallo;
  }
  return data;
}

export const panel = () => rpc("vendedores_panel");

export function guardarPerfil(id, nombre, comision, clave) {
  return rpc("vendedores_guardar", {
    p_id: id, p_nombre: nombre, p_tipo: comision.tipo, p_valor: comision.valor, p_clave: clave
  });
}

export const nombrarOrganizador = nombre => rpc("vendedores_organizador", { p_nombre: nombre });
export const cambiarEstado = (id, accion) => rpc("vendedores_estado", { p_id: id, p_accion: accion });
export const invitar = id => rpc("vendedores_invitar", { p_id: id });
export const asignar = (evento, seleccion) => rpc("vendedores_asignar", {
  p_evento: evento, p_seleccion: seleccion
});

export function registrarPago(id, titularidad, importe, fecha, nota, clave, reversa = null) {
  return rpc("vendedores_pago", {
    p_id: id, p_titularidad: titularidad, p_importe: importe,
    p_fecha: fecha, p_nota: nota, p_clave: clave, p_reversa: reversa
  });
}

export const resumenInicio = () => rpc("vendedores_inicio");
