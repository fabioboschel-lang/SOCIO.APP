import { configurarComision } from "./comisiones.js";
import { guardarPerfil } from "./servicioVendedores.js";
import { enviar, medir, nodo, nombreRequerido } from "./vista.js";

export function formularioPerfil(perfil, alGuardar) {
  const nombre = nombreRequerido(perfil?.nombre);
  const inicial = perfil ?? { tipo: "ninguna", valor: null };
  const comision = configurarComision(inicial);
  const formulario = nodo("form", "vd-grupo",
    nodo("label", "", "Nombre del vendedor", nombre),
    comision.grupo,
    nodo("p", "vd-nota", "Los cambios se aplican a las nuevas compras de los eventos que heredan esta comisión."));
  const clave = crypto.randomUUID();
  enviar(formulario, perfil ? "Guardar cambios" : "Crear vendedor", async () => {
    const condiciones = comision.leer();
    const id = await guardarPerfil(perfil?.id ?? null, nombre.value.trim(), condiciones, clave);
    if (!id || !formulario.isConnected) return;
    if (!perfil) medir("profile_created");
    if (condiciones.tipo !== inicial.tipo || String(condiciones.valor) !== String(inicial.valor)) {
      medir("commission_configured");
    }
    alGuardar(id);
  });
  return formulario;
}
