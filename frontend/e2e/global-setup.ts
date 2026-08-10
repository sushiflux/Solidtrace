import { chromium, FullConfig } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

// package.json hat "type": "module" - __dirname existiert unter ESM nicht, deshalb ueber
// import.meta.url herleiten statt der klassischen CommonJS-Variable.
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Loggt jeden benoetigten Test-User genau EINMAL vor der gesamten Testsuite ein und speichert
// den authentifizierten Cookie-Zustand auf der Platte (Playwright storageState). Die einzelnen
// Tests laden diesen Zustand nur noch, statt sich jedes Mal neu einzuloggen - wichtig, weil der
// Login-Endpoint ueber ein Rate-Limit verfuegt (siehe AuthController "LoginPolicy") und viele
// Tests mit eigenem Login sonst schnell in ein 429 laufen wuerden.
// Bewusst nur 2 User (nicht 3): der Login-Endpoint hat ein Rate-Limit von 5 Versuchen/Minute
// (siehe Program.cs "LoginPolicy") - jeder Login hier UND in login.spec.ts zaehlt dagegen.
// "editor" uebernimmt sowohl die Einzeltests als auch die Owner-Rolle im Zugriffsanfrage-Test.
const USERS: Record<string, { username: string; password: string }> = {
  editor: { username: 'editor', password: 'editor' },
  weber: { username: 'weber', password: 'Demo123!' }
};

const AUTH_DIR = path.join(__dirname, '.auth');

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL as string;

  if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });

  const browser = await chromium.launch();

  for (const [key, creds] of Object.entries(USERS)) {
    const page = await browser.newPage({ baseURL });
    await page.goto('/login');
    await page.locator('input[type="text"]').fill(creds.username);
    await page.locator('input[type="password"]').fill(creds.password);
    await page.getByRole('button', { name: 'Anmelden' }).click();
    await page.waitForURL('**/');
    await page.context().storageState({ path: path.join(AUTH_DIR, `${key}.json`) });
    await page.close();
  }

  await browser.close();
}
