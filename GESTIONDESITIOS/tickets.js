import { registrarEvento } from "../analytics.js";
import { supabase } from "../supabase.js";
import { estructuraGestion, mostrarNombreEvento } from "./estructura.js";
import { preciohtml } from "../RECICLAJE/CREATE/precio.js";

export async function GestionTickets(app, eventId, navigate) {
  app.innerHTML = estructuraGestion("Gestionar entradas", `
    <section id="gestion-content" inert aria-busy="true">
      ${preciohtml}
    </section>
  `, { entradas: true });

  const backButton = app.querySelector("#gestion-back");
  const saveButton = app.querySelector("#gestion-save");
  const content = app.querySelector("#gestion-content");
  const capacityInput = app.querySelector("#create-capacidad");
  capacityInput.addEventListener("input", () => {
    void registrarEvento("capacity_changed", { interfaz: "manage_tickets" });
  });
  const ticketList = app.querySelector("#create-ticket-list");
  const addButton = app.querySelector("#create-add-ticket");
  const confirmacion = app.querySelector("#gestion-confirmacion");
  const errorMessage = app.querySelector("#gestion-error");
  const template = ticketList.querySelector(".create-ticket-card").cloneNode(true);

  void registrarEvento("view", { interfaz: "manage_tickets" });
  backButton.addEventListener("click", () => {
    void registrarEvento("back_click", { interfaz: "manage_tickets" });
    navigate("home");
  });

  function showError(message) {
    errorMessage.textContent = message;
    errorMessage.hidden = false;
  }

  function clearError() {
    errorMessage.textContent = "";
    errorMessage.hidden = true;
  }

  function setContentBusy(busy) {
    content.toggleAttribute("inert", busy);
    content.setAttribute("aria-busy", String(busy));
  }

  function showLoadError(message) {
    showError(message);
    content.removeAttribute("aria-busy");
    saveButton.textContent = "Guardar cambios";
  }

  function configureCard(card, index, ticket = {}) {
    card.dataset.ticketIndex = String(index);
    card.dataset.ticketId = ticket.id ? String(ticket.id) : "";
    card.querySelector(".create-ticket-number").textContent = `Entrada ${index + 1}`;

    const nameInput = card.querySelector(".create-ticket-name");
    nameInput.addEventListener("input", () => {
      void registrarEvento("ticket_name_changed", { interfaz: "manage_tickets" });
    });
    const priceInput = card.querySelector(".create-ticket-price");
    priceInput.addEventListener("input", () => {
      void registrarEvento("ticket_price_changed", { interfaz: "manage_tickets" });
    });
    const limitInput = card.querySelector(".create-ticket-limit");
    limitInput.addEventListener("input", () => {
      void registrarEvento("ticket_limit_changed", { interfaz: "manage_tickets" });
    });
    const limitContainer = card.querySelector(".create-ticket-limit-input");
    const radios = [...card.querySelectorAll(".create-ticket-limit-mode")];
    const removeButton = card.querySelector(".create-ticket-remove");

    nameInput.id = `gestion-ticket-name-${index}`;
    nameInput.closest(".create-field").querySelector("label").htmlFor = nameInput.id;
    priceInput.id = `gestion-ticket-price-${index}`;
    priceInput.closest(".create-field").querySelector("label").htmlFor = priceInput.id;

    radios.forEach((radio) => {
      radio.name = `gestion-ticket-limit-${index}`;
      radio.checked = radio.value === (ticket.limite == null ? "none" : "limited");
    });

    nameInput.value = ticket.nombre || "";
    priceInput.value = ticket.precio ?? "";
    limitInput.value = ticket.limite ?? "";
    limitContainer.hidden = ticket.limite == null;

    radios.forEach((radio) => {
      radio.addEventListener("change", () => {
        void registrarEvento("limit_mode_changed", { interfaz: "manage_tickets" });
        limitContainer.hidden = radio.value !== "limited";
      });
    });

    removeButton.hidden = false;
    removeButton.addEventListener("click", () => {
      confirmacion.textContent = "";
      void registrarEvento("ticket_remove", { interfaz: "manage_tickets" });
      if (ticketList.children.length <= 1) return;
      const siguiente = card.nextElementSibling ?? card.previousElementSibling;
      card.remove();
      renumberCards();
      siguiente?.querySelector(".create-ticket-name").focus();
    });
  }

  function renumberCards() {
    [...ticketList.children].forEach((card, index) => {
      card.querySelector(".create-ticket-number").textContent = `Entrada ${index + 1}`;
      card.dataset.ticketIndex = String(index);

      const nameInput = card.querySelector(".create-ticket-name");
      const priceInput = card.querySelector(".create-ticket-price");
      nameInput.id = `gestion-ticket-name-${index}`;
      nameInput.closest(".create-field").querySelector("label").htmlFor = nameInput.id;
      priceInput.id = `gestion-ticket-price-${index}`;
      priceInput.closest(".create-field").querySelector("label").htmlFor = priceInput.id;

      card.querySelectorAll(".create-ticket-limit-mode").forEach((radio) => {
        radio.name = `gestion-ticket-limit-${index}`;
      });

      const removeButton = card.querySelector(".create-ticket-remove");
      removeButton.hidden = ticketList.children.length === 1;
      removeButton.setAttribute("aria-label", `Quitar entrada ${index + 1}`);
    });
  }

  function renderTickets(tickets) {
    ticketList.innerHTML = "";
    const entries = tickets.length ? tickets : [{}];

    entries.forEach((ticket, index) => {
      const card = template.cloneNode(true);
      configureCard(card, index, ticket);
      ticketList.appendChild(card);
    });

    renumberCards();
  }

  addButton.addEventListener("click", () => {
    confirmacion.textContent = "";
    void registrarEvento("ticket_add", { interfaz: "manage_tickets" });
    const card = template.cloneNode(true);
    configureCard(card, ticketList.children.length);
    ticketList.appendChild(card);
    renumberCards();
    card.querySelector(".create-ticket-name").focus();
  });

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (!saveButton.isConnected) return;
  if (authError || !authData?.user) {
    showLoadError("La sesión no está disponible. Volvé a iniciar sesión.");
    return;
  }

  const userId = authData.user.id;
  const { data: evento, error: eventError } = await supabase
    .from("Eventos")
    .select("id, nombre, capacidad")
    .eq("id", eventId)
    .eq("ID usuario", userId)
    .maybeSingle();

  if (!saveButton.isConnected) return;
  if (eventError || !evento) {
    showLoadError("No se pudo encontrar el evento seleccionado.");
    return;
  }

  mostrarNombreEvento(app, evento.nombre);
  capacityInput.value = evento.capacidad ?? "";

  const { data: tickets, error: ticketsError } = await supabase
    .from("ticketsdate")
    .select("id, nombre, precio, limite, orden")
    .eq("eventid", eventId)
    .order("orden", { ascending: true });

  if (!saveButton.isConnected) return;
  if (ticketsError) {
    showLoadError("No se pudieron cargar los tipos de entrada.");
    return;
  }

  let savedCapacity = Number(evento.capacidad);
  const savedTickets = new Map((tickets || []).map((ticket) => [String(ticket.id), ticket]));
  renderTickets(tickets || []);
  setContentBusy(false);
  saveButton.disabled = false;
  saveButton.textContent = "Guardar cambios";

  content.addEventListener("input", () => { confirmacion.textContent = ""; });

  saveButton.addEventListener("click", async () => {
    void registrarEvento("save_click", { interfaz: "manage_tickets" });
    clearError();
    confirmacion.textContent = "";

    const capacity = Number(capacityInput.value);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000000) {
      showError("Ingresá una capacidad total válida, entre 1 y 1.000.000.");
      capacityInput.focus();
      return;
    }

    const cards = [...ticketList.querySelectorAll(".create-ticket-card")];
    const payload = [];

    for (let index = 0; index < cards.length; index++) {
      const card = cards[index];
      const nombre = card.querySelector(".create-ticket-name").value.trim();
      const precioValue = card.querySelector(".create-ticket-price").value;
      const precio = Number(precioValue);
      const mode = card.querySelector(".create-ticket-limit-mode:checked")?.value;
      const limiteValue = card.querySelector(".create-ticket-limit").value;
      const limite = mode === "limited" ? Number(limiteValue) : null;

      if (!nombre || nombre.length > 80) {
        showError(`Completá un nombre válido para la entrada ${index + 1}.`);
        card.querySelector(".create-ticket-name").focus();
        return;
      }

      if (precioValue === "" || !Number.isFinite(precio) || precio < 0 || precio > 100000000) {
        showError(`Ingresá un precio válido para la entrada ${index + 1}.`);
        card.querySelector(".create-ticket-price").focus();
        return;
      }

      if (mode === "limited" && (!Number.isInteger(limite) || limite < 1 || limite > 1000000)) {
        showError(`Ingresá un límite válido para la entrada ${index + 1}.`);
        card.querySelector(".create-ticket-limit").focus();
        return;
      }

      const id = card.dataset.ticketId;
      payload.push({
        ...(id ? { id } : {}),
        eventid: eventId,
        nombre,
        precio,
        limite,
        orden: index
      });
    }

    const nombresVistos = new Set();
    for (let index = 0; index < payload.length; index++) {
      const nombreNormalizado = payload[index].nombre.trim().toLocaleLowerCase("es");
      if (nombresVistos.has(nombreNormalizado)) {
        showError(`Ya creaste una entrada llamada ${payload[index].nombre.toUpperCase()}.`);
        cards[index].querySelector(".create-ticket-name").focus();
        return;
      }
      nombresVistos.add(nombreNormalizado);
    }

    saveButton.disabled = true;
    saveButton.textContent = "Guardando...";
    backButton.disabled = true;
    setContentBusy(true);
    let insertUnconfirmed = false;
    let madeChanges = false;

    try {
      const existingTickets = payload.filter((ticket) => ticket.id);
      const newTickets = payload
        .filter((ticket) => !ticket.id)
        .map(({ eventid, nombre, precio, limite, orden }) => ({
          eventid,
          nombre,
          precio,
          limite,
          orden
        }));

      for (const ticket of existingTickets) {
        const savedTicket = savedTickets.get(ticket.id);
        if (savedTicket && savedTicket.nombre === ticket.nombre && savedTicket.precio != null &&
            Number(savedTicket.precio) === ticket.precio &&
            (savedTicket.limite == null ? null : Number(savedTicket.limite)) === ticket.limite &&
            savedTicket.orden != null && Number(savedTicket.orden) === ticket.orden) {
          continue;
        }

        const { data: updatedTicket, error: updateTicketError } = await supabase
          .from("ticketsdate")
          .update({
            nombre: ticket.nombre,
            precio: ticket.precio,
            limite: ticket.limite,
            orden: ticket.orden
          })
          .eq("id", ticket.id)
          .eq("eventid", eventId)
          .select("id")
          .maybeSingle();

        if (updateTicketError) throw updateTicketError;
        if (!updatedTicket) throw new Error("No se pudo actualizar uno de los tipos de entrada.");
        madeChanges = true;
        savedTickets.set(ticket.id, ticket);
      }

      if (newTickets.length) {
        insertUnconfirmed = true;
        const { data: insertedTickets, error: insertTicketsError, status: insertStatus } = await supabase
          .from("ticketsdate")
          .insert(newTickets)
          .select("id, orden");

        if (insertTicketsError) {
          if (insertStatus >= 400 && insertStatus < 500 && insertStatus !== 408) {
            insertUnconfirmed = false;
          }
          throw insertTicketsError;
        }

        const idsByOrder = new Map((insertedTickets || []).map((ticket) => [Number(ticket.orden), ticket.id]));
        if (newTickets.some((ticket) => idsByOrder.get(ticket.orden) == null)) {
          throw new Error("No se confirmaron las entradas agregadas.");
        }
        for (const ticket of newTickets) {
          const id = String(idsByOrder.get(ticket.orden));
          cards[ticket.orden].dataset.ticketId = id;
          payload[ticket.orden].id = id;
          savedTickets.set(id, { ...ticket, id });
        }
        madeChanges = true;
        insertUnconfirmed = false;
      }

      if (capacity !== savedCapacity) {
        const { data: updatedEvent, error: capacityError } = await supabase
          .from("Eventos")
          .update({ capacidad: capacity })
          .eq("id", eventId)
          .eq("ID usuario", userId)
          .select("id")
          .maybeSingle();

        if (capacityError) throw capacityError;
        if (!updatedEvent) throw new Error("No se pudo actualizar la capacidad del evento.");
        madeChanges = true;
        savedCapacity = capacity;
      }

      const currentIds = new Set(payload.map((ticket) => ticket.id));
      const removedIds = [...savedTickets.keys()].filter((id) => !currentIds.has(id));

      if (removedIds.length) {
        const { data: deleted, error: deleteError } = await supabase
          .from("ticketsdate")
          .delete()
          .eq("eventid", eventId)
          .in("id", removedIds)
          .select("id");

        if (deleteError) throw deleteError;

        const deletedIds = new Set((deleted || []).map((ticket) => String(ticket.id)));
        if (deletedIds.size) madeChanges = true;
        deletedIds.forEach((id) => savedTickets.delete(id));
        const unconfirmedIds = removedIds.filter((id) => !deletedIds.has(id));
        if (unconfirmedIds.length) {
          const { data: remaining, error: verifyError } = await supabase
            .from("ticketsdate")
            .select("id")
            .eq("eventid", eventId)
            .in("id", unconfirmedIds);
          if (verifyError || remaining?.length) {
            throw verifyError ?? new Error("No se confirmó la eliminación de una entrada.");
          }
        }
        removedIds.forEach((id) => savedTickets.delete(id));
      }

      void registrarEvento("saved", { interfaz: "manage_tickets" });
      if (saveButton.isConnected) confirmacion.textContent = "Capacidad y entradas guardadas.";
    } catch (error) {
      console.error("Error guardando tickets:", error);
      if (error?.message === "Vendedores: la comisión fija supera el precio de una entrada.") {
        showError((madeChanges ? "Se guardaron algunos cambios. " : "") +
          "La comisión fija de un vendedor supera el precio de una entrada. Revisá el precio o la comisión del evento.");
      } else if (insertUnconfirmed) {
        showError("No pudimos confirmar las entradas nuevas. Volvé a abrir esta pantalla para revisar qué se guardó.");
      } else {
        showError(madeChanges
          ? "Se guardaron algunos cambios. Volvé a intentarlo para completar el guardado."
          : "No se pudieron guardar los cambios. Volvé a intentarlo.");
      }
    } finally {
      saveButton.disabled = insertUnconfirmed;
      saveButton.textContent = "Guardar cambios";
      backButton.disabled = false;
      setContentBusy(false);
    }
  });
}
