import { defineConfig } from '@playwright/test';

// Muhitni e2e/run.mjs yoqadi: npm run e2e
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 3, // har testda bir nechta brauzer oynasi va Python ishlaydi
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  forbidOnly: true,
  use: {
    baseURL: process.env.E2E_URL ?? 'http://localhost:14173',
    // server/sinov: HTTPS, sertifikatni sinov markazi bergan
    ignoreHTTPSErrors: process.env.E2E_URL?.startsWith('https:') ?? false,
    locale: 'uz-UZ',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
