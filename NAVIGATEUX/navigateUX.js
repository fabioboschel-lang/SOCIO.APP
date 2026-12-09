import { registrarEvento } from "../analytics.js";
import { navigate } from "../navigate.js";
import { NavigateHome } from "./navigateHome.js";
import { NavigateMercadoPago } from "./navigateMercadoPago.js";

export function NavigateUX(app, rutaActiva) {
  const navigation = document.createElement("nav");
  navigation.className = "navigate-ux";
  navigation.setAttribute("aria-label", "Navegación principal");

  const home = NavigateHome(() => ir("home", "home_click"));
  const billetera = NavigateMercadoPago(() => ir("mercadopago", "mercadopago_click"));
  (rutaActiva === "home" ? home : billetera).setAttribute("aria-current", "page");

  function ir(ruta, evento) {
    if (ruta === rutaActiva) return;
    void registrarEvento(evento, { interfaz: "navigation" });
    navigate(ruta);
    window.scrollTo(0, 0);
  }

  navigation.append(home, billetera);
  app.appendChild(navigation);
  return navigation;
}
