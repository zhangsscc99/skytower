import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4310',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    headless: true,
    browserName: 'chromium',
  },
  webServer: {
    command: 'node e2e/server.mjs',
    url: 'http://127.0.0.1:4310/',
    reuseExistingServer: true,
    timeout: 10_000,
  },
});
