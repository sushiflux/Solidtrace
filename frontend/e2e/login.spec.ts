import { test, expect } from '@playwright/test';

// Bewusst OHNE gespeicherten Auth-Zustand (siehe global-setup.ts) - genau der Login-Vorgang
// selbst ist hier der Testgegenstand.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Login', () => {
  test('falsches Passwort zeigt eine Fehlermeldung', async ({ page }) => {
    await page.goto('/login');
    await page.locator('input[type="text"]').fill('editor');
    await page.locator('input[type="password"]').fill('definitiv-falsch');
    await page.getByRole('button', { name: 'Anmelden' }).click();

    await expect(page.getByText('Ungültige Anmeldedaten')).toBeVisible();
    await expect(page).toHaveURL(/login/);
  });

  test('korrekte Zugangsdaten fuehren zum Dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.locator('input[type="text"]').fill('editor');
    await page.locator('input[type="password"]').fill('editor');
    await page.getByRole('button', { name: 'Anmelden' }).click();

    await page.waitForURL('**/');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });
});
