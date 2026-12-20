import { defineConfig } from '@playwright/test'
import base from './playwright.config.ts'

// Gerçek Supabase projesine bağlanır ve iki deneme hesabı açar; bu yüzden olağan testlerden ayrıdır.
export default defineConfig({
  ...base,
  testDir: 'tests/live',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [['list'], ['json', { outputFile: '.audit/canli.json' }]],
})
