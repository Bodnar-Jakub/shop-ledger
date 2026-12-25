import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  // Files built into the styles would be refused by the page's security rules.
  build: { outDir: 'dist', assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120_000 },
})
