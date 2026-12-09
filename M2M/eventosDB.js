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

export async function guardarPortada(eventId, socioId, portada) {
  if (!portada.urlPublica) {
    const { data: sesion, error: errorSesion } = await supabase.auth.getUser();
    if (errorSesion || sesion.user?.id !== socioId) {
      throw errorSesion ?? new Error("No se pudo confirmar el usuario.");
    }

    const extension = portada.archivo.name.match(/\.([a-z0-9]{1,10})$/i)?.[1] ?? "img";
    const ruta = `${socioId}/${crypto.randomUUID()}.${extension}`;
    const bucket = supabase.storage.from("eventos");
    const { error } = await bucket.upload(ruta, portada.archivo, {
      upsert: false,
      contentType: portada.archivo.type
    });
    if (error) throw error;
    portada.urlPublica = bucket.getPublicUrl(ruta).data.publicUrl;
  }

  const { data, error } = await supabase.rpc("guardar_portada_evento", {
    p_eventid: eventId,
    p_imagen: portada.urlPublica
  });
  if (error || data !== true) throw error ?? new Error("No se confirmó la portada.");
  return portada.urlPublica;
}
