import { defineConfig } from '@playwright/test'

// Playwright sends production Secure cookies over local HTTP on localhost.
const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000'
const { hostname, protocol } = new URL(baseURL)
const local = ['127.0.0.1', 'localhost'].includes(hostname)
if (!local && process.env.E2E_ALLOW_WRITES !== 'true') {
  throw new Error('Use an isolated test deployment and explicitly enable E2E_ALLOW_WRITES')
}
if (!local && protocol !== 'https:') throw new Error('Remote E2E requires HTTPS')

if (!local && !/^[a-zA-Z0-9]+$/.test(process.env.E2E_RUN_ID ?? '')) {
  throw new Error('Remote E2E requires a unique alphanumeric E2E_RUN_ID')
}

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    baseURL,
    storageState: process.env.E2E_STORAGE_STATE,
    actionTimeout: 15_000,
    navigationTimeout: 40_000,
    locale: 'en-US',
  },
})
