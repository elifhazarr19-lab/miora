import { defineConfig } from '@playwright/test'

// Kurulu Chrome kullanılır; ayrıca tarayıcı indirmek gerekmez.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 2,
  timeout: 30_000,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5173', channel: 'chrome', locale: 'tr-TR', timezoneId: 'Europe/Istanbul', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
})
