import { supabase } from "../supabase.js";

export async function obtenerEvento(socioId, eventId) {
  try {
    let consulta = supabase
      .from("Eventos")
      .select(`
        id,
        nombre,
        imagen,
        descripcion,
        fecha,
        ubicacion,
        "ID usuario"
      `)
      .eq("ID usuario", socioId);

    if (eventId) {
      consulta = consulta.eq("id", eventId);
    }

    const { data: evento, error } = await consulta.maybeSingle();

    if (error) {
      console.error("Error de Supabase al obtener evento:", { socioId, eventId, error });
      return null;
    }

    if (!evento) {
      console.warn("No se encontró el evento solicitado:", { socioId, eventId });
      return null;
    }

    return evento;
  } catch (error) {
    console.error("Excepción inesperada consultando Eventos:", { socioId, eventId, error });
    return null;
  }
}

export async function guardarDescripcion(eventId, socioId, descripcion) {
  const { data, error } = await supabase
    .from("Eventos")
    .update({ descripcion })
    .eq("id", eventId)
    .eq("ID usuario", socioId)
    .select("id")
    .maybeSingle();

  if (error || !data) throw error ?? new Error("No se confirmó la descripción.");
}
