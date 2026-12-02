import { defineConfig } from '@playwright/test';
import { chromeDnsArgs } from './scripts/public-dns.mjs';

const baseURL = process.env.BASE_URL || 'http://localhost:3487';
const target = new URL(baseURL);
const local = target.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(target.hostname);
if (target.href !== `${target.origin}/` || (!local && target.origin !== 'https://docs.kolobovdjp.org')) {
  throw new Error('BASE_URL must be a local development origin or the public Papertrail demo origin.');
}

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'evidence/playwright-results',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  retries: 0,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'evidence/playwright-html', open: 'never' }],
    ['json', { outputFile: 'evidence/playwright.json' }],
  ],
  use: {
    baseURL,
    browserName: 'chromium',
    launchOptions: { executablePath: '/usr/bin/google-chrome', args: await chromeDnsArgs(target.origin) },
    viewport: { width: 1440, height: 900 },
    actionTimeout: 12_000,
    navigationTimeout: 20_000,
    // Traces can contain signed cookies/headers: enable explicitly for local diagnosis only.
    trace: target.protocol === 'http:' && process.env.E2E_TRACE === '1' ? 'on' : 'off',
  },
});
