import { defineConfig, devices } from '@playwright/test';

// Testet gegen eine bereits laufende Instanz (lokal: docker-compose auf Port 5173, CI: der im
// ci.yml gestartete compose-Stack) statt selbst einen Server zu starten - die App braucht eine
// echte Backend+DB-Verbindung, die waere in einem isolierten Playwright-Webserver nicht dabei.
export default defineConfig({
  testDir: './e2e',
  // Tests teilen sich denselben Backend/DB-Zustand (u.a. den Login-Rate-Limiter) - deshalb
  // bewusst sequenziell statt parallel, um Flakiness durch gegenseitige Beeinflussung zu vermeiden.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['list']] : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } }
  ]
});
