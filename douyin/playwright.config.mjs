export default {
  testDir: './e2e',
  workers: 1,
  timeout: 95000,
  outputDir: '/tmp/skytower-douyin4-results',
  webServer: { command: 'node scripts/serve.mjs', port: 4311, reuseExistingServer: false },
  use: {
    baseURL: 'http:' + '//127.0.0.1:4311',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3, hasTouch: true, isMobile: true
  }
}
