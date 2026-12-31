import { expect, test } from '@playwright/test';
import { access, firstLogin, shot, watch } from './helpers';

test("l'auditeur documente une feuille, joint une pièce et vise ; le chef voit et vise à son tour", async ({
  page,
  browser,
}) => {
  await firstLogin(page, 'auditeur@demo.test', access().demo);
  await expect(page).toHaveURL(/\/missions$/);
  const problems = watch(page);
  await page.getByRole('link', { name: /Teranga Négoce/ }).click();
  await page.getByRole('navigation', { name: 'Cycles' }).getByRole('link').first().click();
  await expect(page.getByText('Constats et conclusion')).toBeVisible();
  const url = page.url();

  await page
    .getByLabel(/^Statut : /)
    .first()
    .selectOption('FAIT');
  await page
    .getByLabel('Constats', { exact: true })
    .fill('## Travaux réalisés\n- Rapprochement effectué\nAucun écart.');
  await page.getByLabel('Conclusion', { exact: true }).fill('Cycle conforme.');
  await page.locator('input[type=file]').setInputFiles({
    name: 'justificatif.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
  });
  await expect(page.getByText('justificatif.pdf')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger justificatif.pdf' }).click();
  expect((await download).suggestedFilename()).toBe('justificatif.pdf');

  // Refus normal (réponse 409) tant qu'une diligence reste à faire.
  expect(problems).toEqual([]);
  await page.getByRole('button', { name: 'Viser', exact: true }).click();
  await expect(page.getByText('Des diligences sont encore à faire')).toBeVisible();
  problems.length = 0;
  for (const select of await page.getByLabel(/^Statut : /).all()) await select.selectOption('FAIT');
  await page.getByRole('button', { name: 'Viser', exact: true }).click();
  await expect(page.getByText('Visa apposé')).toBeVisible();
  await expect(page.getByLabel('Constats', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Rapprochement effectué')).toBeVisible();
  await expect(page.getByText('Cycle conforme.')).toBeVisible();
  await shot(page, 'feuille-visee');
  expect(problems).toEqual([]);

  const chef = await (await browser.newContext()).newPage();
  await firstLogin(chef, 'chef@demo.test', access().demo);
  await expect(chef).toHaveURL(/\/missions$/);
  await chef.goto(url);
  await chef.getByRole('button', { name: 'Viser', exact: true }).click();
  await expect(chef.getByText('Visa apposé')).toBeVisible();
  // Une balance déséquilibrée est refusée sans rien enregistrer.
  await chef.getByRole('link', { name: 'Balances', exact: true }).click();
  await chef.getByRole('button', { name: /Importer la balance/ }).click();
  await chef.getByLabel('Fichier de balance').setInputFiles({
    name: 'desequilibree.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'Compte;Intitulé;Débit;Crédit\n521000;Banque;1000;0\n101000;Capital;0;900\n',
    ),
  });
  await chef.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(chef.getByText('Balance refusée')).toBeVisible();
  await chef.context().close();
});

test("tous les écrans de l'associé s'affichent sans erreur", async ({ page }) => {
  await firstLogin(page, 'associe@demo.test', access().demo);
  await expect(page).toHaveURL(/\/tableau$/);
  const problems = watch(page);
  const visit = async (path: string, name: string) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('main')).not.toContainText('Une erreur est survenue');
    await shot(page, name);
  };
  await page.waitForLoadState('networkidle');
  const mission = (await page
    .getByRole('link', { name: /Teranga Négoce.*, exercice/ })
    .getAttribute('href'))!;
  for (const p of ['missions', 'tableau', 'clients', 'referentiel', 'journal', 'compte'])
    await visit(`/${p}`, p);
  for (const p of [
    '',
    'permanent',
    'balances',
    'maitresses',
    'pieces',
    'notes',
    'synthese',
    'cloture',
    'parametres',
  ])
    await visit(`${mission}/${p}`, `mission-${p || 'dossier'}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(mission, 'mobile-dossier');
  // Sur téléphone, la page ne déborde jamais : seuls les tableaux défilent.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(problems).toEqual([]);
});

test("l'administrateur du cabinet gère les comptes sans voir les missions", async ({ page }) => {
  await firstLogin(page, 'admin@demo.test', access().demo);
  await expect(page).toHaveURL(/\/utilisateurs$/);
  await expect(page.getByText('auditeur@demo.test')).toBeVisible();
  await shot(page, 'utilisateurs');
  await expect(
    page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('link', { name: 'Missions' }),
  ).toHaveCount(0);
});

test('le super administrateur ne peut utiliser que Authenticator', async ({ page }) => {
  const { emailOffered } = await firstLogin(page, 'plateforme@demo.test', access().operator);
  expect(emailOffered).toBe(false);
  await expect(page).toHaveURL(/\/compte$/);
  await shot(page, 'super-admin');
});
