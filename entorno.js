// Sólo datos públicos. Los orígenes locales y de prueba no deben escribir en WELINK.
const publicado = location.origin === "https://passflow.space" ||
  (location.origin === "https://fabioboschel-lang.github.io" && location.pathname.startsWith("/SOCIO.APP/"));

export const entorno = publicado ? {
  supabaseUrl: "https://qexgbswdbwlpydolpcll.supabase.co",
  supabaseKey: "sb_publishable_3Vo6VOuDzVbN5355c9HeDA_1YwQPR6l",
  retorno: "https://passflow.space",
  portal: "https://vendedores.passflow.space/",
  ventas: "https://ventas.passflow.space/",
  scanner: "https://qr.passflow.space/"
} : {
  supabaseUrl: "http://127.0.0.1:54321",
  supabaseKey: "sb_publishable_reemplazar_por_clave_local",
  retorno: new URL("./", location.href).href,
  portal: "http://127.0.0.1:4173/",
  ventas: "http://127.0.0.1:4174/",
  scanner: "http://127.0.0.1:4175/"
};
