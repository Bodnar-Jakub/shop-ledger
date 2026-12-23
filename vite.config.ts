import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { outDir: 'dist' },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120_000 },
})
