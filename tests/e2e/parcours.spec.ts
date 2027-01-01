import { expect, test } from '@playwright/test';
import { access, firstLogin, shot, signupToken, watch } from './helpers';

test("l'auditeur documente une feuille, joint une pièce et vise ; le chef voit et vise à son tour", async ({
  page,
  browser,
}) => {
  await firstLogin(page, 'auditeur@demo.test', access().demo);
  await expect(page).toHaveURL(/\/missions$/);
  const problems = watch(page);
  await page
    .getByRole('main')
    .getByRole('link', { name: /Teranga Négoce/ })
    .click();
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
  for (const p of ['missions', 'tableau', 'clients', 'referentiel', 'trames', 'journal', 'compte'])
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
    'report',
    'parametres',
  ])
    await visit(`${mission}/${p}`, `mission-${p || 'dossier'}`);
  // Une feuille créée à tort se supprime avec un motif.
  await page.goto(mission);
  await page.getByRole('button', { name: /Ajouter une feuille/ }).click();
  await page.getByLabel('Cycle', { exact: false }).last().selectOption('A5');
  await page.getByLabel('Titre').fill('Feuille en double');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page
    .getByRole('link', { name: /Feuille en double/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await page.getByLabel(/^Motif/).fill('Créée en double par erreur');
  await shot(page, 'feuille-suppression');
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();
  await expect(page.getByText('Feuille supprimée')).toBeVisible();
  await expect(page.getByRole('link', { name: /Feuille en double/ })).toHaveCount(0);

  // Une trame standard se personnalise, puis se rétablit.
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('link', { name: "Trames d'audit" })
    .click();
  const trame = page.locator('details', { hasText: 'A5 · ' }).first();
  await trame.locator('summary').click();
  await trame.getByRole('button', { name: /^Personnaliser/ }).click();
  await page.getByLabel(/^Diligences/).fill('Compter le stock\nRapprocher les quantités');
  await shot(page, 'trame-edition');
  await page.getByRole('button', { name: 'Enregistrer la trame' }).click();
  await expect(trame.getByText('Personnalisée')).toBeVisible();
  await shot(page, 'referentiel-trame');
  await trame.locator('summary').click();
  await trame.getByRole('button', { name: /^Revenir au standard/ }).click();
  await page.getByRole('button', { name: 'Supprimer ma version' }).click();
  await expect(page.getByText('Personnalisée')).toHaveCount(0);

  // La dernière mission consultée reste à portée dans le menu, même replié.
  await expect(
    page.getByRole('link', { name: 'Dossier annuel A1 à A13', exact: true }),
  ).toHaveAttribute('href', mission);
  // Écran d'ordinateur portable : l'entrée ouverte reste visible dans le menu.
  await page.setViewportSize({ width: 1366, height: 680 });
  await page.goto('/trames');
  await expect(page.getByRole('link', { name: "Trames d'audit", exact: true })).toBeInViewport({
    ratio: 0.9,
  });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  await shot(page, 'menu-portable');
  await page.getByRole('button', { name: 'Replier le menu' }).click();
  await page.getByRole('link', { name: 'Report N vers N+1', exact: true }).click();
  await expect(page).toHaveURL(/\/report$/);
  await page.waitForTimeout(500);
  await shot(page, 'menu-replie');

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

test("un cabinet s'inscrit, complète son dossier, puis le super administrateur l'active", async ({
  page,
  browser,
}) => {
  const problems = watch(page);
  await page.goto('/');
  await expect(page.locator('#tarifs').getByText('Tarif sur demande')).toHaveCount(3);
  await page.getByRole('link', { name: 'Choisir Cabinet' }).click();
  await expect(page.getByText('Formule choisie : Cabinet')).toBeVisible();
  await page.getByLabel(/Raison sociale/).fill('Cabinet Fictif Inscription');
  await page.getByLabel(/Numéro d'inscription/).fill('ONECCA-TEST');
  await page.getByLabel(/adresse e-mail/).fill('fondateur@demo.test');
  await shot(page, 'inscription');
  await page.getByRole('button', { name: 'Recevoir le lien de confirmation' }).click();
  await expect(page.getByText('fondateur@demo.test')).toBeVisible();
  await shot(page, 'inscription-envoyee');

  await page.goto(`/inscription#${await signupToken()}`);
  await page.reload();
  const password = 'Karite-Pirogue-5527';
  await page.getByLabel(/Nom complet/).fill('Aïssatou Exemple');
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Créer mon accès' }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  await firstLogin(page, 'fondateur@demo.test', password);
  await expect(page).toHaveURL(/\/activation$/);
  // Aucun autre écran n'est ouvert avant l'activation.
  await page.goto('/missions');
  await expect(page).toHaveURL(/\/activation$/);
  const send = page.getByRole('button', { name: 'Envoyer mon dossier' });
  await expect(send).toBeDisabled();
  await page.getByLabel(/NINEA/).fill('000000000 (fictif)');
  await page.getByLabel(/RCCM/, { exact: false }).first().fill('SN-DKR-FICTIF');
  await page.getByLabel('Adresse').fill('Dakar');
  await page.getByLabel('Téléphone').fill('+221 00 000 00 00');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Informations enregistrées')).toBeVisible();
  const file = {
    name: 'attestation.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\ntrailer<<>>\n%%EOF\n'),
  };
  for (const input of await page.locator('input[type=file]').all()) await input.setInputFiles(file);
  await expect(page.getByText('attestation.pdf')).toHaveCount(2);
  await shot(page, 'dossier-inscription');
  await send.click();
  await expect(page.getByText(/Dossier envoyé le/)).toBeVisible();
  await shot(page, 'dossier-en-analyse');

  const operator = await (await browser.newContext()).newPage();
  const { emailOffered } = await firstLogin(operator, 'plateforme@demo.test', access().operator);
  // Le super administrateur n'a droit qu'à Authenticator.
  expect(emailOffered).toBe(false);
  await expect(operator).toHaveURL(/\/compte$/);
  await operator.getByLabel(/Mot de passe actuel/).fill(access().operator);
  await operator.getByLabel(/Nouveau mot de passe/).fill(password);
  await operator.getByLabel(/Confirmation/).fill(password);
  await operator.locator('form').first().locator('[type=submit]').click();
  await operator.waitForLoadState('networkidle');
  await operator.goto('/plateforme');
  const seen = watch(operator);
  await expect(operator.getByText('1 cabinet attend votre décision')).toBeVisible();
  await shot(operator, 'plateforme');
  await operator.getByRole('link', { name: 'Ouvrir Cabinet Fictif Inscription' }).click();
  await expect(operator.getByText('fondateur@demo.test')).toBeVisible();
  await shot(operator, 'plateforme-cabinet');
  await operator.getByRole('button', { name: 'Activer le cabinet' }).click();
  await expect(operator.getByText('Cabinet activé')).toBeVisible();
  await operator.goto('/plateforme/formules');
  await operator.getByRole('button', { name: 'Modifier Grand cabinet' }).click();
  await shot(operator, 'plateforme-formule');
  await operator.keyboard.press('Escape');
  await operator.waitForLoadState('networkidle');
  await shot(operator, 'plateforme-formules');
  expect(seen).toEqual([]);

  await page.goto('/abonnement');
  await expect(page.getByText('Essai gratuit')).toBeVisible();
  await shot(page, 'abonnement');
  await page.goto('/missions');
  await expect(page.getByRole('heading', { name: 'Missions' })).toBeVisible();
  await page.goto('/utilisateurs');
  await expect(page.getByText('Gère aussi les comptes')).toBeVisible();
  expect(problems).toEqual([]);
});
