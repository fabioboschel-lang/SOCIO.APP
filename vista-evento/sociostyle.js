// Este módulo se comparte con la vista previa de SOCIO.APP.
const basicas = 'eventid, "color de fondo", planilla, tipografia';

export async function consultarApariencia(supabase, eventId, socioId) {
  function consultar(columnas) {
    const consulta = supabase.from("sociostyle").select(columnas).eq("eventid", eventId);
    if (socioId !== undefined) consulta.eq("socioid", socioId);
    return consulta.maybeSingle();
  }

  const actual = await consultar(basicas + ", apariencia");
  if (!actual.error) return { estilo: actual.data, admiteOpciones: true };

  const { code, message } = actual.error;
  if (!["42703", "PGRST204"].includes(code) || !message?.includes("apariencia")) {
    throw actual.error;
  }

  const compatible = await consultar(basicas);
  if (compatible.error) throw compatible.error;
  return { estilo: compatible.data, admiteOpciones: false };
}
