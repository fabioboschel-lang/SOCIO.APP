const { test, expect } = require("@playwright/test");
const { simularRed } = require("./red");

let errores;
test.beforeEach(async ({ context }) => { errores = await simularRed(context); });
test.afterEach(() => { expect(errores).toEqual([]); });

// El mismo test de la aplicación, con el CDN y la analítica sustituidos localmente.
require("../tests/inicio.spec");
