const { test, expect } = require("@playwright/test");
const { conectar } = require("./postgres");
const { pagos } = require("./pagos");
const { simularRed, usuarios } = require("./red");
const { randomUUID } = require("node:crypto");

const boton = (pagina, name) => pagina.getByRole("button", { name, exact: true });
const texto = (pagina, nombre) => pagina.getByText(nombre, { exact: true });
const tarjeta = (pagina, nombre) => pagina.locator("article").filter({ has: texto(pagina, nombre) });
const navegar = (pagina, nombre) => boton(pagina.locator("nav"), nombre).click();
const titulo = (pagina, nombre) => expect(pagina.locator("h1")).toHaveText(nombre);
const dato = (panel, etiqueta) => panel.locator("dt").filter({ hasText: etiqueta }).locator("+ dd");
const entradasConfirmadas = db => db.servicio(
  'select qr_token, "event-id" as evento from public."Tickets" where "Estado"=$1 and "User"=$2',
  ["sí", usuarios["ventas.passflow.space"]]);

test("el organizador edita el evento y recibe el límite de comisión al cambiar el precio", async ({ page, context }) => {
  const db = await conectar();
  try {
    const errores = await simularRed(context, db.api);
    const dueno = { id: usuarios["passflow.space"] };
    const id = await db.rpc("vendedores_guardar", {
      p_id: null, p_nombre: "Ana", p_tipo: "fija", p_valor: 500, p_clave: randomUUID()
    }, dueno);
    await db.rpc("vendedores_asignar", {
      p_evento: 1, p_seleccion: [{ id, modo: "heredar", excepcion: null }]
    }, dueno);

    await page.goto("/");
    await page.locator("#googleBtn").click();
    const ficha = tarjeta(page, "Fiesta 1");
    await boton(ficha, "Gestionar ubicación").click();
    await page.locator("#gestion-ubicacion").fill("Salón de prueba");
    await page.locator("#gestion-save").click();
    await expect(page.locator("#gestion-confirmacion")).toHaveText("Ubicación guardada.");
    await page.locator("#gestion-back").click();
    await expect(ficha).toContainText("Salón de prueba");
    await boton(ficha, "Gestionar entradas").click();
    const precio = page.locator("#gestion-ticket-price-0");
    await precio.fill("499");
    await page.locator("#gestion-save").click();
    await expect(page.locator("#gestion-error")).toContainText("La comisión fija de un vendedor supera el precio");
    const precioActual = async () => (await db.servicio("select precio from public.ticketsdate where eventid=1"))[0].precio;
    expect(Number(await precioActual())).toBe(10000);
    await precio.fill("500");
    await page.locator("#gestion-save").click();
    await expect(page.locator("#gestion-confirmacion")).toHaveText("Capacidad y entradas guardadas.");
    expect(Number(await precioActual())).toBe(500);
    expect(errores).toEqual([]);
  } finally {
    await db.cerrar();
  }
});

async function anchos(pagina, ruta) {
  for (const width of [320, 360, 390, 768, 1280]) {
    await pagina.setViewportSize({ width, height: 740 });
    const revision = await pagina.evaluate(async () => {
      await document.fonts.ready;
      const nav = document.querySelector("nav");
      const visibles = [...nav.querySelectorAll("button, a")].every(control => {
        const { x, y, width, height } = control.getBoundingClientRect();
        return x >= 0 && x + width <= innerWidth && y >= 0 && y + height <= innerHeight &&
          control.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      });
      return { visibles, desborde: document.documentElement.scrollWidth > innerWidth };
    });
    expect(revision, ruta + " en " + width + " px").toEqual({ visibles: true, desborde: false });
    await expect(pagina.locator('nav [aria-current="page"]')).toHaveText(ruta);
  }
  await pagina.setViewportSize({ width: 360, height: 740 });
}

async function crear(pagina, nombre, primero = false) {
  await boton(pagina, primero ? "+ Añadir mi primer vendedor" : "+ Añadir vendedor").click();
  await pagina.getByLabel("Nombre del vendedor").fill(nombre);
  if (primero) {
    await pagina.getByLabel("Comisión predeterminada").selectOption("porcentaje");
    await pagina.getByLabel("Porcentaje (%)").fill("10");
    await anchos(pagina, "Vendedores");
  }
  await boton(pagina, "Crear vendedor").click();
  await titulo(pagina, "Vendedor creado");
  const enlace = await pagina.getByLabel("Enlace de vinculación").inputValue();
  if (primero) await anchos(pagina, "Vendedores");
  await boton(pagina, "Volver a Vendedores").click();
  return enlace;
}

async function asignar(pagina, evento, segundo) {
  const ficha = tarjeta(pagina, evento);
  await boton(ficha, "Añadir vendedores").click();
  await pagina.getByLabel("Ana", { exact: true }).check();
  await pagina.getByLabel(segundo, { exact: true }).check();
  if (evento === "Fiesta 2") {
    const grupo = pagina.getByRole("group", { name: "Comisión para Ana" });
    await grupo.getByLabel("Comisión del evento").selectOption("fija");
    await grupo.getByLabel("Importe por entrada (ARS)").fill("500");
  }
  await anchos(pagina, "Vendedores");
  await boton(pagina, "Guardar vendedores").click();
  await expect(ficha.locator(".event-vendedores")).toContainText("2 asignados");
}

async function compartir(portal, nombre) {
  const ficha = tarjeta(portal, nombre);
  await texto(ficha, "Compartir mi enlace de venta").click();
  const destino = await ficha.getByRole("link", { name: "WhatsApp" }).getAttribute("href");
  return new URL(destino).searchParams.get("text").split(" ").pop();
}

async function comprar(pagina, url, metodo, login) {
  await pagina.goto(url);
  await expect(pagina.locator("#comprarBtn")).toBeVisible();
  expect(pagina.url().includes("?v=")).toBe(false);
  if (login) {
    await pagina.locator(".bdc-cantidad-mas").click();
    await pagina.locator("#comprarBtn").click();
    await Promise.all([
      pagina.waitForResponse(r => r.url().includes("/auth/v1/token") && r.ok()),
      pagina.locator("#googleBtn").click()
    ]);
    await expect(pagina.locator("#comprarBtn")).toBeVisible();
  }
  for (let i = 0; i < 3; i++) await pagina.locator(".bdc-cantidad-mas").click();
  await pagina.locator("#comprarBtn").click();
  if (metodo === "api") await pagina.locator("#opcionTarjeta").click();
  await pagina.locator("#continuarPago").click();
  if (metodo === "pro") {
    await expect(pagina).toHaveURL("https://proveedor.invalid/pagar");
  } else {
    await pagina.getByLabel("Nombre del titular").fill("Prueba");
    await pagina.getByLabel("Tipo de documento").selectOption("DNI");
    await pagina.getByLabel("Número de documento").fill("11111111");
    await pagina.locator("#tarjetaSubmit").click();
    await expect(pagina.locator("#tarjetaMensaje")).toContainText("Pago aprobado");
  }
}

test("tres sitios, ambos pagos, QR, liquidación externa y devolución", async ({ context, page }) => {
  test.setTimeout(150_000);
  const db = await conectar();
  const mp = pagos(db);
  const errores = await simularRed(context, mp.api);
  const portal = await context.newPage();
  const venta = await context.newPage();
  const resumen = page.locator(".vd-resumen");
  page.on("dialog", d => d.accept());
  let enlace, pro, api;
  try {
    await test.step("Inicio y Billetera conservan sus controles", async () => {
      await page.bringToFront();
      await page.goto("/");
      await page.locator("#googleBtn").click();
      await titulo(page, "Mis eventos");
      await expect(page.locator(".event-card")).toHaveCount(2);
      await expect(page.getByText("Listo para vender")).toHaveCount(2);
      await expect(page.locator("nav button")).toHaveText(["Inicio", "Vendedores", "Billetera"]);
      const ficha = tarjeta(page, "Fiesta 1");
      await expect(ficha.locator(".event-management-grid button")).toHaveCount(3);
      await expect(ficha.getByLabel("Abrir página de venta")).toHaveAttribute("href", "https://ventas.passflow.space/#/evento/1");
      await expect(ficha.getByLabel("Abrir escáner")).toHaveAttribute("href", "https://qr.passflow.space/?evento=1");
      await anchos(page, "Inicio");
      await navegar(page, "Billetera");
      await expect(page.locator(".mercadopago-method-tag")).toHaveText(["Checkout Pro", "Checkout API"]);
      await anchos(page, "Billetera");
    });

    await test.step("Crear tres perfiles y asignar dos en cada evento antes del canje", async () => {
      await navegar(page, "Vendedores");
      await expect(texto(page, "Hacé que otras personas vendan por vos")).toBeVisible();
      await expect(page.locator("h1")).toBeFocused();
      await anchos(page, "Vendedores");
      await texto(page, "Cómo te ven los vendedores").click();
      await page.getByLabel("Nombre del establecimiento").fill("Club local");
      await boton(page, "Guardar nombre").click();
      await expect(texto(page, "Nombre guardado.")).toBeVisible();
      enlace = await crear(page, "Ana", true);
      await crear(page, "Beto");
      await crear(page, "Carla");
      await expect(page.locator("article")).toHaveCount(3);
      await anchos(page, "Vendedores");
      await navegar(page, "Inicio");
      await asignar(page, "Fiesta 1", "Beto");
      await asignar(page, "Fiesta 2", "Carla");
      await navegar(page, "Vendedores");
      await expect(dato(tarjeta(page, "Ana"), "Eventos asignados")).toHaveText("2");
      await expect(dato(tarjeta(page, "Beto"), "Eventos asignados")).toHaveText("1");
      await expect(dato(tarjeta(page, "Carla"), "Eventos asignados")).toHaveText("1");
    });

    await test.step("Canje vía OAuth PKCE, confirmación de identidad y enlaces de ambos eventos", async () => {
      await portal.bringToFront();
      await portal.goto(enlace);
      await boton(portal, "Ingresar con Google").click();
      await titulo(portal, "Revisá tu invitación");
      await expect(texto(portal, "Club local")).toBeVisible();
      await expect(texto(portal, "Ana")).toBeVisible();
      await boton(portal, "Vincular mi cuenta").click();
      await titulo(portal, "Tus eventos");
      await expect(portal.locator("article")).toHaveCount(2);
      pro = await compartir(portal, "Fiesta 1");
      api = await compartir(portal, "Fiesta 2");
      expect(pro !== api).toBe(true);
      await anchos(portal, "Eventos");
    });

    await test.step("Compra triple en cada checkout sin contabilizar el retorno del navegador", async () => {
      await venta.bringToFront();
      await comprar(venta, pro, "pro", true);
      await venta.goto(mp.retorno());
      await expect(venta.locator("#checkoutProResultado")).toContainText("Pago pendiente de confirmación");
      await comprar(venta, api, "api", false);
      await page.bringToFront();
      await navegar(page, "Inicio");
      await navegar(page, "Vendedores");
      await expect(dato(resumen, "Entradas vendidas")).toHaveText("0");
      await expect(dato(resumen, "Ventas generadas")).toContainText("0,00");
      await expect(dato(resumen, "Importe atribuido neto")).toHaveCount(0);
      await expect(dato(resumen, "Devoluciones y contracargos")).toHaveCount(0);
      await boton(tarjeta(page, "Ana"), "Administrar vendedor").click();
      await boton(page, "Suspender").click();
      await expect(texto(page, "Vendedor suspendido.")).toBeVisible();
      await portal.reload();
      await expect(portal.getByText(/Perfil suspendido/)).toBeVisible();
      await expect(portal.locator(".compartir")).toHaveCount(0);
    });

    await test.step("Webhooks firmados retrasados y repetidos, escáner de un solo uso", async () => {
      for (const [i, metodo] of ["pro", "api"].entries()) {
        expect(await mp.notificar(metodo, i)).toBe("paid");
        expect(await mp.notificar(metodo, i)).toBe("paid");
      }
      const tickets = await entradasConfirmadas(db);
      expect(tickets).toHaveLength(6);
      const escanear = () => db.rpc("scanner_validate", {
        p_eventid: 1, p_key: "55555555-5555-4555-8555-555555555555",
        p_qr_token: tickets.find(t => t.evento === "1").qr_token
      }, null, true);
      expect((await escanear()).status).toBe("valid");
      expect((await escanear()).status).toBe("used");
      await boton(page, "Reactivar").click();
      await expect(texto(page, "Vendedor reactivado.")).toBeVisible();
      await expect(dato(resumen, "Entradas vendidas")).toHaveText("6");
      await expect(dato(resumen, "Ventas generadas")).toContainText("60.000,00");
      await expect(dato(resumen, "Pendientes")).toContainText("4.500,00");
    });

    await test.step("Pago externo y métricas compartidas sin exponer la nota del dueño", async () => {
      await texto(page, "Registrar pago").click();
      await page.getByLabel("Importe (ARS)").fill("4500");
      await page.getByLabel("Nota o referencia").fill("Referencia interna");
      await anchos(page, "Vendedores");
      await boton(page, "Confirmar registro").click();
      await expect(texto(page, "Pago externo registrado.")).toBeVisible();
      await expect(dato(resumen, "Pendientes")).toContainText("0,00");
      await portal.bringToFront();
      await portal.getByRole("link", { name: "Rendimiento" }).click();
      await titulo(portal, "Rendimiento");
      await expect(dato(portal, "Pagadas (registradas)")).toContainText("4.500,00");
      await expect(dato(tarjeta(portal, "Fiesta 1"), "Comisión generada")).toContainText("3.000,00");
      await expect(dato(tarjeta(portal, "Fiesta 2"), "Comisión generada")).toContainText("1.500,00");
      await expect(portal.locator("body")).not.toContainText("Referencia interna");
      await anchos(portal, "Rendimiento");
    });

    await test.step("Reversión y ajuste a favor del organizador", async () => {
      expect(await mp.notificar("api", 1, { status: "refunded", transaction_amount_refunded: 30000 })).toBe("refunded");
      await portal.reload();
      await expect(dato(portal, "A favor del organizador")).toContainText("1.500,00");
      await page.bringToFront();
      await navegar(page, "Inicio");
      await expect(tarjeta(page, "Fiesta 1").locator(".event-vendedores")).toContainText("3 entradas netas");
      await navegar(page, "Vendedores");
      await expect(dato(resumen, "Entradas vendidas")).toHaveText("3");
      await expect(dato(resumen, "Ventas generadas")).toContainText("60.000,00");
      await expect(dato(tarjeta(page, "Ana"), "Ventas generadas")).toContainText("60.000,00");
      await expect(dato(resumen, "Ajuste a tu favor")).toContainText("1.500,00");
      await page.getByLabel("Evento", { exact: true }).selectOption("2");
      await expect(dato(resumen, "Entradas vendidas")).toHaveText("0");
      await expect(dato(resumen, "Ventas generadas")).toContainText("30.000,00");
      await page.getByLabel("Evento", { exact: true }).selectOption("");
      await boton(tarjeta(page, "Ana"), "Administrar vendedor").click();
      const eventoReembolsado = page.locator(".vd-historial > li").filter({ has: page.getByRole("heading", { name: "Fiesta 2", exact: true }) });
      await expect(dato(eventoReembolsado, "Ventas generadas")).toContainText("30.000,00");
      await texto(eventoReembolsado, "Ver detalle del evento").click();
      await expect(dato(eventoReembolsado, "Devoluciones y contracargos")).toContainText("30.000,00");
      await boton(page, "Corregir registro").click();
      await expect(texto(page, "Corrección registrada.")).toBeVisible();
      await expect(dato(resumen, "Pendientes")).toContainText("3.000,00");
      await boton(page, "Desvincular cuenta").click();
      await expect(texto(page, "Cuenta desvinculada.")).toBeVisible();
      await portal.reload();
      await expect(portal.getByLabel("Código de vinculación")).toBeVisible();
    });
    expect(errores).toEqual([]);
  } finally {
    mp.restaurar();
    await db.cerrar();
  }
});

async function invitar(db, dueno, nombre) {
  const id = await db.rpc("vendedores_guardar", {
    p_id: null, p_nombre: nombre, p_tipo: "ninguna", p_valor: null, p_clave: randomUUID()
  }, dueno);
  const { codigo } = await db.rpc("vendedores_invitar", { p_id: id }, dueno);
  return { id, codigo };
}

async function asignarPerfil(db, dueno, perfil, evento) {
  await db.rpc("vendedores_asignar", {
    p_evento: evento, p_seleccion: [{ id: perfil.id, modo: "heredar", excepcion: null }]
  }, dueno);
}

test("código manual, dos organizadores, cuenta sin eventos y asignaciones posteriores", async ({ page, context }) => {
  const db = await conectar();
  try {
    const errores = await simularRed(context, db.api);
    const primero = { id: usuarios["passflow.space"] };
    const segundo = { id: "10000000-0000-4000-8000-000000000002" };
    await db.rpc("vendedores_organizador", { p_nombre: "Club Norte" }, primero);
    await db.rpc("vendedores_organizador", { p_nombre: "Club Sur" }, segundo);
    const norte = await invitar(db, primero, "Ana");
    const sur = await invitar(db, segundo, "Ana");
    await asignarPerfil(db, segundo, sur, 3);

    await page.goto("https://vendedores.passflow.space/");
    await boton(page, "Ingresar con Google").click();
    async function canjear(perfil, nombre) {
      await page.getByLabel("Código de vinculación").fill(perfil.codigo);
      await boton(page, "Revisar código").click();
      await titulo(page, "Revisá tu invitación");
      await expect(texto(page, nombre)).toBeVisible();
      await boton(page, "Vincular mi cuenta").click();
      await titulo(page, "Tus eventos");
    }
    await canjear(norte, "Club Norte");
    await expect(texto(page, "Todavía no tenés eventos")).toBeVisible();
    await page.getByRole("link", { name: "Cuenta" }).click();
    await page.getByRole("link", { name: "Vincular otro código" }).click();
    await canjear(sur, "Club Sur");
    await asignarPerfil(db, primero, norte, 1);
    await page.reload();
    await expect(page.locator(".grupo")).toHaveCount(2);
    const grupo = nombre => page.locator(".grupo").filter({ has: texto(page, nombre) });
    await expect(grupo("Club Norte").locator("h3")).toHaveText("Fiesta 1");
    await expect(grupo("Club Sur").locator("h3")).toHaveText("Fiesta 3");
    await expect(texto(page, "Comisión no configurada")).toHaveCount(2);
    await expect(texto(page, "Fiesta 2")).toHaveCount(0);
    expect(errores).toEqual([]);
  } finally {
    await db.cerrar();
  }
});

test("compras directas por ambos métodos, incluidos enlaces de otro evento", async ({ page, context }) => {
  const db = await conectar();
  const mp = pagos(db);
  try {
    const peticiones = [];
    const errores = await simularRed(context, solicitud => {
      if (solicitud.pathname.startsWith("/functions/v1/create-")) {
        peticiones.push({
          evento: String(solicitud.datos.event_id),
          atribucion: Object.hasOwn(solicitud.datos, "vendedor_token")
        });
      }
      return mp.api(solicitud);
    });
    const dueno = { id: usuarios["passflow.space"] };
    const cuenta = { id: usuarios["vendedores.passflow.space"] };
    const perfil = await invitar(db, dueno, "Ana");
    await asignarPerfil(db, dueno, perfil, 1);
    await db.rpc("vendedores_vincular", { p_codigo: perfil.codigo, p_confirmar: true }, cuenta);
    const { perfiles } = await db.rpc("vendedores_portal", {}, cuenta);
    const enlace = perfiles[0].eventos[0].token;
    expect(Boolean(enlace)).toBe(true);

    await comprar(page, "https://ventas.passflow.space/#/evento/1", "pro", true);
    await comprar(page, "https://ventas.passflow.space/#/evento/2?v=" + enlace, "api", false);
    expect(peticiones).toEqual([{ evento: "1", atribucion: false }, { evento: "2", atribucion: false }]);
    expect(await mp.notificar("pro", 0)).toBe("paid");
    expect(await mp.notificar("api", 1)).toBe("paid");
    expect(await entradasConfirmadas(db)).toHaveLength(6);
    const resumen = await db.rpc("vendedores_inicio", {}, dueno);
    expect(resumen.map(e => e.entradas)).toEqual([0, 0]);
    const portal = await db.rpc("vendedores_portal", {}, cuenta);
    expect(portal.perfiles[0].movimientos).toHaveLength(0);
    expect(errores).toEqual([]);
  } finally {
    mp.restaurar();
    await db.cerrar();
  }
});
