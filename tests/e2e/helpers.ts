import { expect, type Page } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const LOCAL = path.resolve(__dirname, '../../.local/e2e');
export const access = () =>
  JSON.parse(readFileSync(path.join(LOCAL, 'acces.json'), 'utf8')) as {
    demo: string;
    operator: string;
  };
export const shot = (page: Page, name: string) =>
  page.screenshot({ path: path.join(LOCAL, 'captures', `${name}.png`), fullPage: true });

/** Code Authenticator (RFC 6238), calculé comme le ferait le téléphone. */
export function totp(secret: string) {
  const bits = [...secret.replace(/\s/g, '')]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac('sha1', key).update(counter).digest();
  const at = h[19]! & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Première connexion d'un compte : mot de passe, puis activation d'Authenticator. */
export async function firstLogin(page: Page, email: string, password: string) {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(password);
  await page.getByRole('button', { name: 'Continuer' }).click();
  const show = page.getByRole('button', { name: 'Afficher le QR code' });
  const choose = page.getByRole('button', { name: /application Authenticator/ });
  await expect(show.or(choose)).toBeVisible();
  const emailOffered = await page.getByLabel('Code à 6 chiffres reçu par e-mail').isVisible();
  if (await choose.isVisible()) await choose.click();
  await show.click();
  const secret = (await page.locator('code').textContent())!;
  await page.getByLabel("Code à 6 chiffres affiché par l'application").fill(totp(secret));
  await page.getByRole('button', { name: "J'ai noté mes codes" }).click();
  return { emailOffered };
}

/** Jeton du dernier lien d'inscription, lu dans le journal de l'API (aucun e-mail ne part en test). */
export async function signupToken() {
  const read = () =>
    readFileSync(path.join(LOCAL, 'api.log'), 'utf8')
      .match(/inscription#(\S+)/g)
      ?.at(-1);
  await expect.poll(read).toBeTruthy();
  return read()!.split('#')[1]!;
}

/** Relève les erreurs de page et les réponses serveur en échec. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`${page.url()} : ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`${page.url()} : ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
  });
  return problems;
}
