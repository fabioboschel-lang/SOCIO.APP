const { test, expect } = require("@playwright/test");
const { simularRed } = require("./red");

const codigo = "a".repeat(32);
const evento = { id: 7, nombre: "Noche", fecha: "2027-12-17T03:00Z", estado: "Sin entradas" };
const boton = (page, name) => page.getByRole("button", { name, exact: true });

test("reintentar la invitación conserva el perfil, el contexto del evento y la privacidad", async ({ page, context }) => {
  const perfiles = [];
  const analitica = [];
  const solicitudes = [];
  const errores = await simularRed(context, ({ pathname, datos }) => {
    switch (pathname.split("/").at(-1)) {
      case "Eventos": return [evento];
      case "ticketsdate": return [];
      case "tiene_medio_de_cobro": return true;
      case "vendedores_inicio": return [];
      case "vendedores_panel": return { perfiles, eventos: [evento], organizador: "Local de prueba" };
      case "vendedores_guardar":
        solicitudes.push(datos);
        perfiles.push({
          id: "perfil", nombre: datos.p_nombre, tipo: datos.p_tipo, valor: datos.p_valor, activo: true,
          vinculado: false, eventos: [], pagos: [], movimientos: [], periodos: []
        });
        return "perfil";
      case "vendedores_invitar": return { codigo, vence: "2027-06-30T12:00:00Z" };
      case "vendedores_estado": solicitudes.push(datos); return null;
      case "increment_analytics_counter": analitica.push(datos); return 1;
      default: throw new Error("Petición inesperada");
    }
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.locator("#googleBtn").click();
  await boton(page, "Añadir vendedores").click();
  await boton(page, "Crear un vendedor").click();
  const nombre = page.getByLabel("Nombre del vendedor");
  await nombre.fill("   ");
  await boton(page, "Crear vendedor").click();
  await expect(nombre).toBeFocused();
  await nombre.fill("  Azul <br>  ");
  await page.getByLabel("Comisión predeterminada").selectOption("porcentaje");
  const porcentaje = page.getByLabel("Porcentaje (%)");
  await porcentaje.fill("100,01");
  await boton(page, "Crear vendedor").click();
  await expect(porcentaje).toBeFocused();
  expect(solicitudes).toHaveLength(0);
  await porcentaje.fill("10,25");
  await page.route("**/rpc/vendedores_invitar", route => route.abort(), { times: 1 });
  await boton(page, "Crear vendedor").click();
  await expect(page.getByRole("alert")).toContainText("El perfil ya existe");
  await expect(page.locator("code")).toHaveCount(0);
  await boton(page, "Reintentar").click();
  await expect(page.locator("#codigo-vinculacion")).toHaveText(codigo);
  expect(solicitudes).toHaveLength(1);
  expect(solicitudes[0]).toMatchObject({ p_tipo: "porcentaje", p_valor: "10.25", p_nombre: "Azul <br>" });
  await boton(page, "Volver al evento").click();
  await expect(page.getByRole("checkbox", { name: "Azul <br>" })).not.toBeChecked();
  await boton(page, "Volver a Inicio").click();
  await boton(page, "Vendedores").click();
  await boton(page, "Administrar vendedor").click();
  page.once("dialog", dialog => dialog.accept());
  await boton(page, "Revocar invitación").click();
  await expect(page.getByText("Invitaciones anteriores revocadas.")).toBeVisible();
  expect(solicitudes[1]).toEqual({ p_id: "perfil", p_accion: "revocar" });
  expect(JSON.stringify(analitica)).not.toContain(codigo);
  expect(JSON.stringify(analitica)).not.toContain("Azul");
  expect(errores).toEqual([]);
});

test("sin eventos se puede volver a Inicio, recuperar el panel y crear un perfil", async ({ page, context }) => {
  const errores = await simularRed(context, ({ pathname }) => {
    switch (pathname.split("/").at(-1)) {
      case "Eventos": return [];
      case "vendedores_panel": return { perfiles: [], eventos: [], organizador: "Local de prueba" };
      case "increment_analytics_counter": return 1;
      default: throw new Error("Petición inesperada");
    }
  });
  await page.goto("/");
  await page.locator("#googleBtn").click();
  await page.locator("#create-back").click();
  await expect(boton(page, "Crear mi primer evento")).toBeVisible();
  await page.route("**/rpc/vendedores_panel", route => route.abort(), { times: 1 });
  await boton(page, "Vendedores").click();
  await expect(page.getByRole("alert")).toContainText("No se pudieron cargar los datos");
  await boton(page, "Reintentar").click();
  await boton(page, "+ Añadir mi primer vendedor").click();
  await expect(page.getByLabel("Nombre del vendedor")).toBeVisible();
  await expect(page.getByLabel("Comisión predeterminada")).toHaveValue("ninguna");
  expect(errores).toEqual([]);
});
