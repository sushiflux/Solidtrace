import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test.use({ storageState: path.join(__dirname, '.auth/editor.json') });

test('Ersetzen-Flow: neue Revision verweist auf die alte, ohne sie zu veraendern', async ({ page }) => {
  const projectName = `E2E Ersetzen ${Date.now()}`;

  await page.goto('/');
  await page.getByRole('button', { name: 'Neues Projekt' }).click();
  await page.getByPlaceholder('Projektname (z.B. Firewall Core)').fill(projectName);
  await page.getByPlaceholder('Beschreibung...').fill('Testet das Ersetzen-Feature.');
  await page.getByRole('button', { name: 'Erstellen' }).click();

  await page.getByPlaceholder('Projekte durchsuchen...').fill(projectName);
  await page.locator('tr', { hasText: projectName }).getByTitle('Öffnen').click();

  // Erste Revision mit zwei Eintraegen anlegen.
  await page.getByRole('button', { name: 'Neue Revision' }).last().click();
  await page.getByRole('button', { name: '+ Change' }).click();
  await page.locator('[contenteditable]').first().click();
  await page.keyboard.type('VLAN 20 fuer Produktionsanlagen eingerichtet.');
  await page.getByRole('button', { name: '+ Fix' }).click();
  await page.locator('[contenteditable]').nth(1).click();
  await page.keyboard.type('VLAN 30 fuer Bueronetzwerk eingerichtet.');
  await page.getByRole('button', { name: 'Speichern' }).click();

  await expect(page.locator('.revision-card').first()).toContainText('v1.0');

  // "Ersetzen" auf der gerade erstellten Karte anklicken.
  await page.locator('.revision-card').first().getByRole('button', { name: 'Ersetzen' }).click();
  await expect(page.getByText(/Ersetzt Revision v1\.0/)).toBeVisible();

  // Zweiten (per Einfuegereihenfolge) vorausgefuellten Eintrag als entfernt markieren, statt ihn
  // tatsaechlich zu loeschen - genau das ist der Kern des Features.
  await page.getByRole('button', { name: '✕ Entfernen' }).nth(1).click();
  await expect(page.getByRole('button', { name: '↺ Wiederherstellen' })).toBeVisible();

  await page.getByRole('button', { name: 'Speichern' }).click();

  const cards = page.locator('.revision-card');
  const newCard = cards.first();
  const oldCard = cards.nth(1);

  await expect(newCard).toContainText('v1.1');
  await expect(newCard).toContainText('ersetzt Revision v1.0');
  // Der durchgestrichene, aber weiterhin vorhandene zweite Eintrag beweist "1:1 kopiert, nur
  // markiert" statt geloescht.
  await expect(newCard).toContainText('VLAN 30 fuer Bueronetzwerk eingerichtet.');

  await expect(oldCard).toContainText('v1.0');
  await expect(oldCard).toContainText('ersetzt durch Revision v1.1');
});
