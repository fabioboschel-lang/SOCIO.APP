const { createHash, randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

// El navegador recibe el SDK instalado. Se sirven las tres aplicaciones desde
// disco en orígenes separados para probar el aislamiento de sesiones.
const sdk = readFileSync(path.join(path.dirname(require.resolve("@supabase/supabase-js")), "umd/supabase.js"), "utf8");
const raiz = path.resolve(__dirname, "../../..");
const sitios = {
  "passflow.space": "SOCIO.APP",
  "vendedores.passflow.space": "vendedores",
  "ventas.passflow.space": "eventos"
};
const usuarios = {
  "passflow.space": "10000000-0000-4000-8000-000000000001",
  "vendedores.passflow.space": "20000000-0000-4000-8000-000000000001",
  "ventas.passflow.space": "30000000-0000-4000-8000-000000000001"
};
const cors = { "Access-Control-Allow-Origin": "*" };

function tarjeta() {
  window.MercadoPago = class {
    cardForm({ form, callbacks }) {
      document.getElementById(form.identificationType.id).add(new Option("DNI", "DNI"));
      document.getElementById(form.id).addEventListener("submit", callbacks.onSubmit);
      callbacks.onFormMounted(null);
      return { getCardFormData: () => ({
        token: "tarjeta-de-prueba", paymentMethodId: "visa", identificationType: "DNI",
        identificationNumber: document.getElementById(form.identificationNumber.id).value
      }) };
    }
  };
}

async function simularRed(context, api) {
  const solicitudes = new Map();
  const sesiones = new Map();
  const errores = [];
  context.on("weberror", evento => errores.push(evento.error().name));
  // No se usa continue ni fetch. Todo pedido desconocido falla sin salir a Internet.
  await context.route("**/*", async route => {
    const req = route.request();
    const { hostname, pathname, searchParams } = new URL(req.url());
    const responder = json => route.fulfill({ json, headers: cors });
    try {
      if (Object.hasOwn(sitios, hostname)) {
        const archivo = pathname === "/" ? "index.html" : pathname.slice(1);
        assert.match(archivo, /^[a-z0-9_/-]+\.(html|js|css|png|svg|webp|jpg|woff2)$/i);
        return await route.fulfill({ path: path.join(raiz, sitios[hostname], archivo) });
      }
      if (hostname === "cdn.jsdelivr.net" && pathname.includes("@supabase/supabase-js")) {
        const esm = pathname.endsWith("+esm");
        return await route.fulfill({
          headers: cors, contentType: "application/javascript",
          body: esm ? sdk + "\nexport const createClient = supabase.createClient;" : sdk
        });
      }
      if (hostname === "sdk.mercadopago.com" && pathname === "/js/v2") {
        return await route.fulfill({ contentType: "application/javascript", body: "(" + tarjeta + ")()" });
      }
      if (hostname === "proveedor.invalid") {
        return await route.fulfill({ contentType: "text/html", body: "<p>Preferencia de prueba</p>" });
      }
      assert(hostname.endsWith(".supabase.co"));
      const datos = req.postData() ? req.postDataJSON() : {};
      const usuario = sesiones.get(req.headers().authorization);
      if (pathname === "/auth/v1/authorize") {
        assert.equal(searchParams.get("provider"), "google");
        assert.equal(searchParams.get("code_challenge_method").toLowerCase(), "s256");
        const retorno = new URL(searchParams.get("redirect_to"));
        assert(Object.hasOwn(usuarios, retorno.hostname));
        assert(!retorno.hash.includes("/vincular/") && !retorno.hash.includes("?v="));
        const codigo = randomUUID();
        solicitudes.set(codigo, { id: usuarios[retorno.hostname], reto: searchParams.get("code_challenge") });
        retorno.searchParams.set("code", codigo);
        return await route.fulfill({
          contentType: "text/html",
          body: "<script>location.replace(" + JSON.stringify(retorno.href) + ")</script>"
        });
      }
      if (pathname === "/auth/v1/token") {
        const { id, reto } = solicitudes.get(datos.auth_code);
        solicitudes.delete(datos.auth_code);
        assert.equal(createHash("sha256").update(datos.code_verifier).digest("base64url"), reto);
        const access_token = randomUUID();
        const user = { id, email: id[0] + "@example.invalid", role: "authenticated" };
        sesiones.set("Bearer " + access_token, user);
        return await responder({ access_token, user, refresh_token: randomUUID(), expires_in: 3600, token_type: "bearer" });
      }
      if (pathname === "/auth/v1/user") {
        assert(usuario);
        return await responder(usuario);
      }
      if (pathname === "/rest/v1/rpc/increment_analytics_counter" && !api) return await responder(1);
      const comprador = sesiones.get("Bearer " + datos.buyer_token);
      const individual = req.headers().accept === "application/vnd.pgrst.object+json";
      return await responder(await api({ pathname, searchParams, datos, usuario, comprador, metodo: req.method(), individual }));
    } catch (error) {
      if (error.code === "P0001" && error.message === "Vendedores: la comisión fija supera el precio de una entrada.") {
        return route.fulfill({ headers: cors, status: 400, json: { message: error.message, code: error.code } });
      }
      // No volcar el cuerpo de la petición, ni códigos ni tokens, en el informe de error.
      const diagnostico = pathname + " — " + (error.code || error.name);
      errores.push(diagnostico);
      console.error(diagnostico);
      await route.fulfill({ headers: cors, status: 400, json: { message: "Error en la ruta local" } });
    }
  });
  return errores;
}
module.exports = { simularRed, usuarios };
