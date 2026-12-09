import { registrarEvento } from "../analytics.js";
import { navigate } from "../navigate.js";

import { NavigateHome } from "./navigateHome.js";
import { NavigateCreate } from "./navigateCreate.js";
import { NavigateMercadoPago } from "./navigateMercadoPago.js";


export function NavigateUX(app) {


  /* =========================
     CONTENEDOR GLOBAL
     ========================= */

  const navigation =
    document.createElement("nav");


  navigation.className =
    "navigate-ux";
  navigation.setAttribute("aria-label", "Navegación principal");


  /* =========================
     CONTENEDORES
     ========================= */

  const home =
    NavigateHome((...args) => {
      void registrarEvento("home_click", { interfaz: "navigation" });
      return navigate(...args);
    });


  const create =
    NavigateCreate((...args) => {
      void registrarEvento("create_click", { interfaz: "navigation" });
      return navigate(...args);
    });


  const mercadopago =
    NavigateMercadoPago((...args) => {
      void registrarEvento("mercadopago_click", { interfaz: "navigation" });
      return navigate(...args);
    });


  /* =========================
     AGREGAR CONTENEDORES
     ========================= */

  navigation.appendChild(
    home
  );


  navigation.appendChild(
    create
  );


  navigation.appendChild(
    mercadopago
  );


  /* =========================
     AGREGAR NAVEGACIÓN
     ========================= */

  app.appendChild(
    navigation
  );


  return navigation;

}