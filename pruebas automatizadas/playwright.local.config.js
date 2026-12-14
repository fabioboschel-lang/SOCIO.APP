const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./integracion",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "https://passflow.space/",
    serviceWorkers: "block",
    browserName: "chromium",
    launchOptions: { executablePath: process.env.CHROMIUM },
    actionTimeout: 6000,
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires"
  }
});
