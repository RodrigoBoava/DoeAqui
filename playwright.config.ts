import { defineConfig, devices } from "@playwright/test";

/**
 * E2E.
 *  - Projeto "public": roda sem Supabase (páginas públicas, acessibilidade, responsividade, redirecionamentos).
 *  - Projeto "full": fluxo completo de doação; exige Supabase local (`supabase start`) e E2E_FULL=1.
 * Usa o Google Chrome instalado (channel: "chrome") ou o Chromium do Playwright.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const useChrome = process.env.E2E_BROWSER_CHANNEL ?? "chrome";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  },
  projects: [
    { name: "desktop", testMatch: /public\.spec\.ts/, use: { ...devices["Desktop Chrome"], channel: useChrome } },
    { name: "mobile", testMatch: /public\.spec\.ts/, use: { ...devices["Pixel 7"], channel: useChrome } },
    { name: "full", testMatch: /full-flow\.spec\.ts/, use: { ...devices["Desktop Chrome"], channel: useChrome } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
