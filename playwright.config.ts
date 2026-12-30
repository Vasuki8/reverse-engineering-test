import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  use: { viewport: { width: 1280, height: 860 }, trace: 'retain-on-failure' },
});
