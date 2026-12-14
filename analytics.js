import { supabase } from "./supabase.js";

/*
 * Versión activa por interfaz.
 * Para comparar variantes, cambiar este valor (por ejemplo, "v2")
 * antes de publicar la nueva versión de la interfaz.
 */
export const VERSIONES_ANALYTICS = {
  session: "v1",
  create_name: "v2",
  create_schedule: "v2",
  create_image: "v2",
  home: "v2",
  manage_date: "v2",
  manage_location: "v2",
  manage_tickets: "v2",
  editor: "v2",
  mercadopago: "v1",
  navigation: "v2",
  vendedores: "v1"
};

const EVENTOS_PERMITIDOS = new Map([
  ["session", new Set(["session_view","session_start_click"])],
  ["create_name", new Set(["view","name_click","name_entered","back_click","submit_attempt"])],
  ["create_schedule", new Set(["view","location_click","location_entered","back_click","submit_attempt","hour_changed","day_changed","month_changed","hour_swiped","day_swiped","month_swiped"])],
  ["create_image", new Set(["view","image_picker_click","image_selected","check_publication_click","restart_click","published","back_click","submit_attempt"])],
  ["home", new Set(["view","manage_location_click","manage_tickets_click","manage_date_click","purchase_copy_click","purchase_copied","purchase_link_click","scan_copy_click","scan_copied","scan_link_click","edit_click"])],
  ["manage_date", new Set(["view","back_click","save_click","field_click","field_changed","saved"])],
  ["manage_location", new Set(["view","back_click","save_click","field_click","field_changed","saved"])],
  ["manage_tickets", new Set(["view","back_click","save_click","ticket_add","ticket_remove","limit_mode_changed","ticket_name_changed","ticket_price_changed","ticket_limit_changed","capacity_changed","saved"])],
  ["editor", new Set(["view","back_click","color_changed","font_changed","layout_changed","save_click","saved","preview_open","edit_open"])],
  ["mercadopago", new Set(["view","authorize_pro_click","authorize_api_click","connected_api","connected_pro"])],
  ["navigation", new Set(["home_click","create_click","mercadopago_click","vendedores_click"])],
  ["vendedores", new Set([
    "view", "add_click", "profile_created", "invite_generated", "invite_share_click",
    "assignment_saved", "commission_configured", "detail_view"
  ])]
]);

const eventosConfirmados = new Set();
const eventosEnCurso = new Set();

function obtenerStorageSesion() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Incrementa en Supabase el contador de una interacción.
 *
 * @param {string} nombre Nombre del evento admitido por la función SQL.
 * @param {{ interfaz?: string, deduplicarPorSesion?: boolean }} opciones
 * @returns {Promise<boolean>} true si Supabase confirmó el incremento.
 */
export async function registrarEvento(nombre, opciones = {}) {
  const interfaz = opciones.interfaz ?? "session";
  const version = VERSIONES_ANALYTICS[interfaz];

  if (!version) {
    console.warn("[Analytics] Interfaz sin versión configurada:", interfaz);
    return false;
  }

  if (!EVENTOS_PERMITIDOS.get(interfaz)?.has(nombre)) {
    console.warn("[Analytics] Evento no permitido:", nombre);
    return false;
  }

  const deduplicarPorSesion =
    opciones.deduplicarPorSesion ??
    (interfaz !== "session" || nombre === "session_view");

  const storage = obtenerStorageSesion();
  const claveDeduplicacion =
    `passflow_analytics_once_${interfaz}_${version}_${nombre}`;

  if (deduplicarPorSesion && (
    eventosEnCurso.has(claveDeduplicacion) || eventosConfirmados.has(claveDeduplicacion)
  )) return false;

  if (deduplicarPorSesion && storage) {
    try {
      if (storage.getItem(claveDeduplicacion) === "1") {
        return false;
      }
    } catch {
      // Si el navegador bloquea sessionStorage, se intenta registrar igualmente.
    }
  }

  if (deduplicarPorSesion) eventosEnCurso.add(claveDeduplicacion);

  try {
    const { error } = await supabase.rpc("increment_analytics_counter", {
      p_interface_name: interfaz,
      p_interface_version: version,
      p_event_name: nombre,
      p_amount: 1
    });

    if (error) {
      console.error("[Analytics] Supabase no pudo registrar el evento:", error);
      return false;
    }

    if (deduplicarPorSesion) eventosConfirmados.add(claveDeduplicacion);
    if (deduplicarPorSesion && storage) {
      try {
        storage.setItem(claveDeduplicacion, "1");
      } catch {
        // El evento ya fue registrado en Supabase; la deduplicación local no es crítica.
      }
    }

    return true;
  } catch (error) {
    console.error("[Analytics] Error de conexión al registrar el evento:", error);
    return false;
  } finally {
    if (deduplicarPorSesion) eventosEnCurso.delete(claveDeduplicacion);
  }
}
