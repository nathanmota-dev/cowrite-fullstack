import { defineConfig } from 'vitest/config'

// Microbenchmarks of pure functions, one at a time so measurements do not compete.
// No database, so no global setup.
export default defineConfig({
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
