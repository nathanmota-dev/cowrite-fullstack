import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Microbenchmarks of pure functions, one at a time so measurements do not compete.
// They need no DOM, so they run in Node without the app's plugins.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: [],
    benchmark: { include: ['src/**/*.bench.ts'] },
    fileParallelism: false,
    maxWorkers: 1,
    sequence: { concurrent: false },
    testTimeout: 60_000,
  },
})
