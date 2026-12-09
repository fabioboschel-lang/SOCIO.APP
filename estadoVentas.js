import { supabase } from "./supabase.js";

async function consultarEntradas(eventIds) {
  const categorias = new Map();
  const pagina = 500;
  for (let inicio = 0; ; inicio += pagina) {
    const { data, error } = await supabase.from("ticketsdate")
      .select("eventid, nombre, precio, limite")
      .in("eventid", eventIds)
      .order("id")
      .range(inicio, inicio + pagina - 1);

    if (error || !data) throw error ?? new Error("No se pudieron verificar las entradas.");
    for (const { eventid, nombre, precio, limite } of data) {
      const etiqueta = nombre?.trim().toLocaleLowerCase("es");
      if (!etiqueta || precio == null || precio === "" || !Number.isFinite(Number(precio)) ||
          Number(precio) < 0 || (limite != null && Number(limite) < 1)) continue;

      const id = String(eventid);
      if (!categorias.has(id)) categorias.set(id, new Map());
      const tipos = categorias.get(id);
      tipos.set(etiqueta, (tipos.get(etiqueta) ?? 0) + 1);
    }

    if (data.length < pagina) break;
  }

  return new Set([...categorias].filter(([, tipos]) => [...tipos.values()].includes(1)).map(([id]) => id));
}

export async function verificarVentas(eventos) {
  const [entradas, pago] = await Promise.allSettled([
    consultarEntradas(eventos.map(evento => evento.id)),
    supabase.rpc("tiene_medio_de_cobro")
  ]);
  return {
    entradas: entradas.status === "fulfilled" ? entradas.value : null,
    pago: pago.status === "fulfilled" && !pago.value.error && typeof pago.value.data === "boolean"
      ? pago.value.data : null
  };
}
