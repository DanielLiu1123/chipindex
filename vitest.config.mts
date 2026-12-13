import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname) },
  },
  test: {
    setupFiles: ['./tests/test-browser-setup.ts'],
    include: ['{features,shared,tests}/**/*.test.{ts,tsx}'],
  },
})
