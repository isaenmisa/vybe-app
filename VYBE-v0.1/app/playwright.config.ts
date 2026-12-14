import { defineConfig, devices } from '@playwright/test';

// Pruebas E2E contra el servidor local compatible con Supabase (dev/local-supabase.mjs)
// y la base de datos con migraciones + semilla. Ver docs/DESARROLLO.md.
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.APP_URL || 'http://localhost:5173',
    ...devices['iPhone 13'],
    browserName: 'chromium',
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
