import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  test: {
    setupFiles: ['./tests/setup/browser.ts'],
    include: ['{src,tests}/**/*.test.{ts,tsx}'],
  },
})
