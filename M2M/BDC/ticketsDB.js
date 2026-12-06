import { supabase } from "../../supabase.js";


/*
============================================================

CANTIDADES SELECCIONADAS

============================================================

Ejemplo:

{
  General: {
    valor: 2000,
    cantidad: 2
  },

  VIP: {
    valor: 5000,
    cantidad: 3
  }
}

============================================================
*/


const cantidadesSeleccionadas = {};


/*
============================================================

OBTENER TICKETS

============================================================
*/


export async function obtenerTickets(eventId) {

  let tickets;
  let error;

  try {
    ({
      data: tickets,
      error
    } = await supabase
      .from("ticketsdate")
      .select("id, eventid, nombre, precio, limite, orden")
      .eq("eventid", eventId)
      .order("orden", { ascending: true })
      .order("id", { ascending: true }));
  } catch (requestError) {
    console.error("Excepción consultando tickets en Supabase:", { eventId, error: requestError });
    throw requestError;
  }


  /*
  ==========================================================

  ERROR

  ==========================================================
  */

  if (error) {

    console.error(
      "Error obteniendo tickets:",
      error
    );

    return null;

  }


  /*
  ==========================================================

  SI NO EXISTEN TICKETS

  ==========================================================
  */

  if (!tickets || tickets.length === 0) {

    return tickets;

  }


  /*
  ==========================================================

  CONTENEDOR

  ==========================================================
  */

  const contenedor =
    document.getElementById(
      "bdcTickets"
    );


  if (!contenedor) {

    console.error(
      "No existe el contenedor bdcTickets."
    );

    return tickets;

  }


  /*
  ==========================================================

  LIMPIAR CONTENEDOR

  ==========================================================
  */

  contenedor.innerHTML = "";


  /*
  ==========================================================

  CREAR FILAS

  ==========================================================
  */

  for (const ticket of tickets) {

    const tipo = ticket.nombre;
    const valor = ticket.precio;


    /*
    ========================================================

    IGNORAR POSICIONES VACIAS

    ========================================================
    */

    if (
      tipo === null ||
      tipo === undefined ||
      valor === null ||
      valor === undefined
    ) {

      continue;

    }


    /*
    ========================================================

    DATOS INICIALES DE LA SELECCION

    ========================================================
    */

    cantidadesSeleccionadas[
      tipo
    ] = {

      valor:
        Number(valor),

      cantidad:
        0

    };


    /*
    ========================================================

    CREAR FILA

    ========================================================
    */

    const fila =
      document.createElement(
        "div"
      );


    fila.className =
      "bdc-ticket";


    /*
    ========================================================

    COLUMNA TIPO

    ========================================================
    */

    const tipoElemento =
      document.createElement(
        "div"
      );


    tipoElemento.className =
      "bdc-columna-tipo";


    tipoElemento.textContent =
      tipo;


    /*
    ========================================================

    COLUMNA VALOR

    ========================================================
    */

    const valorElemento =
      document.createElement(
        "div"
      );


    valorElemento.className =
      "bdc-columna-valor";


    valorElemento.textContent =
      `$${Number(valor).toLocaleString("es-AR")}`;


    /*
    ========================================================

    COLUMNA CANTIDAD

    ========================================================
    */

    const cantidadElemento =
      document.createElement(
        "div"
      );


    cantidadElemento.className =
      "bdc-columna-cantidad";


    /*
    ========================================================

    BOTON MENOS

    ========================================================
    */

    const botonMenos =
      document.createElement(
        "button"
      );


    botonMenos.type =
      "button";


    botonMenos.className =
      "bdc-cantidad-menos";


    botonMenos.textContent =
      "−";


    /*
    ========================================================

    NUMERO DE CANTIDAD

    ========================================================
    */

    const numeroCantidad =
      document.createElement(
        "span"
      );


    numeroCantidad.className =
      "bdc-cantidad-numero";


    numeroCantidad.textContent =
      "0";


    /*
    ========================================================

    BOTON MAS

    ========================================================
    */

    const botonMas =
      document.createElement(
        "button"
      );


    botonMas.type =
      "button";


    botonMas.className =
      "bdc-cantidad-mas";


    botonMas.textContent =
      "+";


    /*
    ========================================================

    BOTON MENOS → LOGICA

    ========================================================
    */

    botonMenos.addEventListener(
      "click",
      () => {

        if (
          cantidadesSeleccionadas[tipo]
            .cantidad <= 0
        ) {

          return;

        }


        cantidadesSeleccionadas[tipo]
          .cantidad--;


        numeroCantidad.textContent =
          cantidadesSeleccionadas[tipo]
            .cantidad;

      }
    );


    /*
    ========================================================

    BOTON MAS → LOGICA

    ========================================================
    */

    botonMas.addEventListener(
      "click",
      () => {

        cantidadesSeleccionadas[tipo]
          .cantidad++;


        numeroCantidad.textContent =
          cantidadesSeleccionadas[tipo]
            .cantidad;

      }
    );


    /*
    ========================================================

    ARMAR COLUMNA CANTIDAD

    ========================================================
    */

    cantidadElemento.appendChild(
      botonMenos
    );


    cantidadElemento.appendChild(
      numeroCantidad
    );


    cantidadElemento.appendChild(
      botonMas
    );


    /*
    ========================================================

    ARMAR FILA

    ========================================================
    */

    fila.appendChild(
      tipoElemento
    );


    fila.appendChild(
      valorElemento
    );


    fila.appendChild(
      cantidadElemento
    );


    /*
    ========================================================

    INSERTAR FILA

    ========================================================
    */

    contenedor.appendChild(
      fila
    );

  }


  /*
  ==========================================================

  DEVOLVER DATOS

  ==========================================================
  */

  return tickets;

}


/*
============================================================

OBTENER CANTIDADES SELECCIONADAS

============================================================

Devuelve una copia del objeto para utilizarlo
desde otros archivos.

============================================================
*/


export function obtenerCantidadesSeleccionadas() {

  return {
    ...cantidadesSeleccionadas
  };

}
