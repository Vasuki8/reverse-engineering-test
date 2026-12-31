import { defineConfig, devices } from '@playwright/test';

/** The tests in browsers.spec.ts use nothing that only some browsers have, so they also run as a phone. */
const everywhere = /browsers\.spec\.ts/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  // GitHub's machines are slow at first.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', actionTimeout: 10_000, viewport: { width: 1280, height: 860 }, trace: 'retain-on-failure' },
  webServer: { command: 'node scripts/serve.mjs dist/site 4173', url: 'http://localhost:4173/robots.txt' },
  projects: [
    { name: 'chrome', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'safari', use: { browserName: 'webkit' } },
    { name: 'edge', testIgnore: /site\.spec\.ts/, use: { browserName: 'chromium', channel: 'msedge' } },
    { name: 'android', testMatch: everywhere, use: devices['Pixel 7'] },
    { name: 'iphone', testMatch: everywhere, use: devices['iPhone 15'] },
    { name: 'ipad', testMatch: everywhere, use: devices['iPad (gen 7)'] },
  ],
});
