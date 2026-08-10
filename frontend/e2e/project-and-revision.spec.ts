import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test.use({ storageState: path.join(__dirname, '.auth/editor.json') });

test('Projekt anlegen und eine Revision erfassen', async ({ page }) => {
  const projectName = `E2E Projekt ${Date.now()}`;

  await page.goto('/');
  await page.getByRole('button', { name: 'Neues Projekt' }).click();
  await page.getByPlaceholder('Projektname (z.B. Firewall Core)').fill(projectName);
  await page.getByPlaceholder('Beschreibung...').fill('Von Playwright erzeugtes Testprojekt.');
  await page.getByRole('button', { name: 'Erstellen' }).click();

  // Ueber die Suche gezielt die eigene Zeile finden statt uns auf Sortierung/Position zu verlassen.
  await page.getByPlaceholder('Projekte durchsuchen...').fill(projectName);
  const row = page.locator('tr', { hasText: projectName });
  await expect(row).toBeVisible();
  await row.getByTitle('Öffnen').click();

  await expect(page.getByRole('heading', { name: new RegExp(projectName) })).toBeVisible();

  // "Neue Revision" existiert zweimal im DOM (schwebender Header + statischer Header) - der
  // schwebende ist erst nach dem Scrollen sichtbar/klickbar, deshalb gezielt der letzte.
  await page.getByRole('button', { name: 'Neue Revision' }).last().click();

  await page.getByRole('button', { name: '+ Security' }).click();
  await page.locator('[contenteditable]').click();
  await page.keyboard.type('Portfreigabe fuer neuen Loadbalancer eingerichtet (E2E-Test).');
  await page.getByRole('button', { name: 'Speichern' }).click();

  const card = page.locator('.revision-card').first();
  await expect(card).toContainText('v1.0');
  await expect(card).toContainText('Portfreigabe fuer neuen Loadbalancer');
  // Gruener Rahmen/Text am Versions-Chip signalisiert eine gueltige (unmanipulierte) Kette -
  // die rote "Manipulation erkannt"-Warnung darf hier unter keinen Umstaenden auftauchen.
  await expect(card.getByText('Manipulation erkannt')).toHaveCount(0);
});
