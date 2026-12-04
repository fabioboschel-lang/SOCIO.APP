import {
  supabase,
  authInicializada
} from "./supabase.js";

import {
  navigate
} from "./navigate.js";

import {
  obtenerUsuarioLocal
} from "./socioID.js";

import {
  procesarAutorizacionMercadoPago
} from "./mpoauthvalidate.js";


/* =========================
   INICIAR APLICACIÓN
   ========================= */

async function iniciarApp() {

  await authInicializada;

  // Procesar primero un posible retorno OAuth de Mercado Pago.
  // Si la autorización se completa, después continúa la navegación
  // normal según el estado del usuario y sus eventos.
  await procesarAutorizacionMercadoPago();


  const userId =
    obtenerUsuarioLocal();


  /* =========================
     NO HAY USUARIO
     ========================= */

  if (!userId) {

    navigate("sesion");

    return;

  }


  /* =========================
     COMPROBAR EVENTO
     ========================= */

  const {
    data: evento,
    error: eventoError
  } =
    await supabase
      .from("Eventos")
      .select("nombre")
      .eq(
        "ID usuario",
        userId
      )
      .limit(1);


  if (eventoError) {

    console.error(
      "Error comprobando evento:",
      eventoError
    );

    return;

  }


  /* =========================
     NO TIENE EVENTO
     ========================= */

  if (
    !evento ||
    evento.length === 0
  ) {

    navigate("create");

    return;

  }


  /* =========================
     TIENE EVENTO
     ========================= */

  navigate("home");

}


/* =========================
   INICIAR APLICACIÓN
   ========================= */

async function arrancarAplicacion() {

  await iniciarApp();

}


/* =========================
   ARRANCAR
   ========================= */

arrancarAplicacion();
