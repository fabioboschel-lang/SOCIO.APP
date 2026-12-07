import { supabase } from "../supabase.js";
import { preciohtml } from "../RECICLAJE/CREATE/precio.js";

export async function GestionTickets(app, eventId, navigate) {
  app.innerHTML = `
    <main class="create-view gestion-view">
      <button type="button" class="gestion-back" id="gestion-back">← Volver</button>
      <header class="gestion-header">
        <h1>Gestionar tickets</h1>
        <p>Configurá la capacidad total y los tipos de entrada de este evento.</p>
      </header>
      <section id="gestion-content">
        ${preciohtml}
      </section>
      <p id="gestion-error" class="gestion-message" role="alert" hidden></p>
      <div class="gestion-actions">
        <button type="button" class="gestion-save" id="gestion-save">Guardar cambios</button>
      </div>
    </main>
  `;

  const backButton = app.querySelector("#gestion-back");
  const saveButton = app.querySelector("#gestion-save");
  const capacityInput = app.querySelector("#create-capacidad");
  const ticketList = app.querySelector("#create-ticket-list");
  const addButton = app.querySelector("#create-add-ticket");
  const errorMessage = app.querySelector("#gestion-error");
  const template = ticketList.querySelector(".create-ticket-card").cloneNode(true);

  backButton.addEventListener("click", () => navigate("home"));

  function showError(message) {
    errorMessage.textContent = message;
    errorMessage.hidden = false;
  }

  function clearError() {
    errorMessage.textContent = "";
    errorMessage.hidden = true;
  }

  function configureCard(card, index, ticket = {}) {
    card.dataset.ticketIndex = String(index);
    card.dataset.ticketId = ticket.id ? String(ticket.id) : "";
    card.querySelector(".create-ticket-number").textContent = `Entrada ${index + 1}`;

    const nameInput = card.querySelector(".create-ticket-name");
    const priceInput = card.querySelector(".create-ticket-price");
    const limitInput = card.querySelector(".create-ticket-limit");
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
        limitContainer.hidden = radio.value !== "limited";
      });
    });

    removeButton.hidden = false;
    removeButton.addEventListener("click", () => {
      if (ticketList.children.length <= 1) return;
      card.remove();
      renumberCards();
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
    const card = template.cloneNode(true);
    configureCard(card, ticketList.children.length);
    ticketList.appendChild(card);
    renumberCards();
  });

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData?.user) {
    showError("La sesión no está disponible. Volvé a iniciar sesión.");
    saveButton.disabled = true;
    return;
  }

  const userId = authData.user.id;
  const { data: evento, error: eventError } = await supabase
    .from("Eventos")
    .select("id, capacidad")
    .eq("id", eventId)
    .eq("ID usuario", userId)
    .maybeSingle();

  if (eventError || !evento) {
    showError("No se pudo encontrar el evento seleccionado.");
    saveButton.disabled = true;
    return;
  }

  capacityInput.value = evento.capacidad ?? "";

  const { data: tickets, error: ticketsError } = await supabase
    .from("ticketsdate")
    .select("id, nombre, precio, limite, orden")
    .eq("eventid", eventId)
    .order("orden", { ascending: true });

  if (ticketsError) {
    showError("No se pudieron cargar los tipos de entrada.");
    saveButton.disabled = true;
    return;
  }

  let originalIds = (tickets || []).map((ticket) => ticket.id);
  renderTickets(tickets || []);

  saveButton.addEventListener("click", async () => {
    clearError();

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
        ...(id ? { id: Number(id) } : {}),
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
      }

      if (newTickets.length) {
        const { error: insertTicketsError } = await supabase
          .from("ticketsdate")
          .insert(newTickets);

        if (insertTicketsError) throw insertTicketsError;
      }

      const { data: updatedEvent, error: capacityError } = await supabase
        .from("Eventos")
        .update({ capacidad: capacity })
        .eq("id", eventId)
        .eq("ID usuario", userId)
        .select("id")
        .maybeSingle();

      if (capacityError) throw capacityError;
      if (!updatedEvent) throw new Error("No se pudo actualizar la capacidad del evento.");

      const currentIds = payload.filter((ticket) => ticket.id).map((ticket) => ticket.id);
      const removedIds = originalIds.filter((id) => !currentIds.includes(id));

      if (removedIds.length) {
        const { error: deleteError } = await supabase
          .from("ticketsdate")
          .delete()
          .eq("eventid", eventId)
          .in("id", removedIds);

        if (deleteError) throw deleteError;
      }

      const { data: savedTickets, error: reloadError } = await supabase
        .from("ticketsdate")
        .select("id, nombre, precio, limite, orden")
        .eq("eventid", eventId)
        .order("orden", { ascending: true });

      if (reloadError) throw reloadError;

      originalIds = (savedTickets || []).map((ticket) => ticket.id);
      renderTickets(savedTickets || []);
      alert("Capacidad y tipos de entrada guardados correctamente.");
    } catch (error) {
      console.error("Error guardando tickets:", error);
      showError(error?.message || "No se pudieron guardar los cambios.");
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Guardar cambios";
    }
  });
}
