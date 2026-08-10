import { test, expect, Browser } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Zwei getrennte Browser-Kontexte (eigene Cookies je Nutzer) simulieren zwei echte Personen -
// so laesst sich der komplette Owner<->Requester-Flow in einem einzigen Test abbilden.
async function contextFor(browser: Browser, authFile: string) {
  return browser.newContext({ storageState: path.join(__dirname, `.auth/${authFile}.json`) });
}

test('Zugriffsanfrage: Requester fragt an, Owner genehmigt ueber die Glocke, Requester kann danach schreiben', async ({ browser }) => {
  const ownerContext = await contextFor(browser, 'editor');
  const ownerPage = await ownerContext.newPage();

  const projectName = `E2E Zugriff ${Date.now()}`;
  await ownerPage.goto('/');
  await ownerPage.getByRole('button', { name: 'Neues Projekt' }).click();
  await ownerPage.getByPlaceholder('Projektname (z.B. Firewall Core)').fill(projectName);
  await ownerPage.getByPlaceholder('Beschreibung...').fill('Testet Zugriffsanfrage + Genehmigung.');
  await ownerPage.getByRole('button', { name: 'Erstellen' }).click();

  await ownerPage.getByPlaceholder('Projekte durchsuchen...').fill(projectName);
  await ownerPage.locator('tr', { hasText: projectName }).getByTitle('Öffnen').click();
  const projectId = ownerPage.url().match(/\/project\/(\d+)/)?.[1];
  expect(projectId).toBeTruthy();

  const requesterContext = await contextFor(browser, 'weber');
  const requesterPage = await requesterContext.newPage();

  await requesterPage.goto(`/project/${projectId}`);
  await expect(requesterPage.getByText('Du hast noch keinen Zugriff auf dieses Projekt.')).toBeVisible();
  await requesterPage.getByRole('button', { name: 'Schreibzugriff anfragen' }).click();
  await expect(requesterPage.getByText('Anfrage gesendet')).toBeVisible();

  // Owner genehmigt ueber die Glocke in der Sidebar (nicht ueber die Projektseite) - genau das
  // ist der Sinn der Benachrichtigungs-Glocke: Anfragen bearbeiten, ohne die Seite zu wechseln.
  // Gezielt ueber data-testid nach unserer projectId filtern statt ueber Text-Matching auf
  // verschachtelten divs - die App loescht nie Daten, bei wiederholten Testlaeufen stehen also
  // durchaus mehrere offene Anfragen gleichzeitig in der Glocke, und ein hasText-Locator auf
  // Vorfahren-divs kann dabei versehentlich die falsche Zeile treffen (siehe Bugfix-Historie:
  // dadurch wurde in der Vergangenheit eine fremde Anfrage genehmigt statt unserer eigenen).
  await ownerPage.getByTitle('Zugriffsanfragen').click();
  const requestRow = ownerPage.getByTestId(`access-request-${projectId}`);
  await expect(requestRow).toBeVisible();
  const approveResponse = ownerPage.waitForResponse(resp => resp.url().includes('/approve') && resp.request().method() === 'POST');
  const refreshResponse = ownerPage.waitForResponse(resp => resp.url().includes('/requests/pending') && resp.request().method() === 'GET');
  await requestRow.getByRole('button', { name: 'Annehmen' }).click();
  await approveResponse;
  await refreshResponse;
  // Nach dem Genehmigen verschwindet die Zeile aus der Glocke - das ist der zuverlaessigste
  // Beweis, dass die Genehmigung serverseitig tatsaechlich durch ist (statt nur zu hoffen, dass
  // der Request rechtzeitig vor dem naechsten Schritt fertig war).
  await expect(requestRow).toHaveCount(0, { timeout: 10000 });

  await requesterPage.reload();
  await expect(requesterPage.getByRole('button', { name: 'Neue Revision' }).last()).toBeVisible();

  await ownerContext.close();
  await requesterContext.close();
});
