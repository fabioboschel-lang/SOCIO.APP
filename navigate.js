import { Sesion } from "./AUTENTICACION/sesion.js";
import { Home } from "./home.js";
import { m2m } from "./M2M/m2m.js";
import { MercadoPago } from "./mercadopago.js";
import { Create } from "./CREATE/create.js";
import { VENDEDORES_ACTIVOS } from "./VENDEDORES/config.js";
import { Vendedores } from "./VENDEDORES/vendedores.js";
import { InvitarVendedor } from "./VENDEDORES/invitarVendedor.js";
import { DetalleVendedor } from "./VENDEDORES/detalleVendedor.js";
import { VendedoresEvento } from "./VENDEDORES/vendedoresEvento.js";

const app = document.getElementById("app");
let disposeScreen;

const routes = {
  sesion: Sesion,
  home: Home,
  m2m: m2m,
  mercadopago: MercadoPago,
  create: Create,
  ...(VENDEDORES_ACTIVOS ? {
    vendedores: Vendedores,
    "vendedor-invitar": InvitarVendedor,
    "vendedor-detalle": DetalleVendedor,
    "vendedores-evento": VendedoresEvento
  } : {})
};

export function navigate(route, contexto) {
  const screen = routes[route];

  if (!screen) {
    console.error("Ruta inexistente:", route);
    return;
  }

  disposeScreen?.();
  const dispose = screen(app, contexto, navigate);
  if (route === "home" || route === "mercadopago") {
    const titulo = app.querySelector("h1");
    titulo.tabIndex = -1;
    titulo.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  disposeScreen = typeof dispose === "function" ? dispose : undefined;
}
