import { registrarEvento } from "../analytics.js";
import { navigate } from "../navigate.js";
import { NavigateHome } from "./navigateHome.js";
import { NavigateMercadoPago } from "./navigateMercadoPago.js";
import { NavigateVendedores } from "./navigateVendedores.js";
import { VENDEDORES_ACTIVOS } from "../VENDEDORES/config.js";

export function NavigateUX(app, rutaActiva) {
  const navigation = document.createElement("nav");
  navigation.className = "navigate-ux";
  navigation.setAttribute("aria-label", "Navegación principal");

  const destinos = [
    ["home", NavigateHome, "home_click"],
    ["vendedores", NavigateVendedores, "vendedores_click"],
    ["mercadopago", NavigateMercadoPago, "mercadopago_click"]
  ];
  for (const [ruta, crearBoton, evento] of destinos) {
    if (ruta === "vendedores" && !VENDEDORES_ACTIVOS) continue;
    const boton = crearBoton(() => ir(ruta, evento));
    if (ruta === rutaActiva) boton.setAttribute("aria-current", "page");
    navigation.append(boton);
  }

  function ir(ruta, evento) {
    if (ruta === rutaActiva) return;
    void registrarEvento(evento, { interfaz: "navigation" });
    navigate(ruta);
    window.scrollTo(0, 0);
  }

  app.appendChild(navigation);
  return navigation;
}
