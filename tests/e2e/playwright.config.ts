import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
/** Avant de lancer : pnpm build (l'API et le site testés sont ceux de la compilation). */
export default defineConfig({
  testDir: __dirname,
  outputDir: path.join(root, '.local/e2e/resultats'),
  workers: 2,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  forbidOnly: !!process.env.CI,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:3100',
    locale: 'fr-FR',
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node tests/e2e/serve-api.mjs',
      cwd: root,
      url: 'http://localhost:4000/api/v1/health',
      timeout: 60_000,
      reuseExistingServer: false,
    },
    {
      command: 'pnpm --filter @audit/web exec next start --port 3100',
      cwd: root,
      url: 'http://localhost:3100/connexion',
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
