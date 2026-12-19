import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./src/test/global-setup.ts'],
    // The test files share one database: run them one at a time.
    fileParallelism: false,
    // Same scope as the backend layer in tools/quality-gate/ci/layers.json.
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: './coverage/unit',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.{test,spec,bench}.ts', 'src/test/**', 'src/**/*.d.ts', 'src/**/*.gen.ts'],
    },
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgres://cowrite:cowrite@localhost:5432/cowrite_test',
      COLLAB_REDIS_ENABLED: 'true',
      REDIS_URL: 'redis://127.0.0.1:6379',
      BETTER_AUTH_SECRET: 'test-secret-with-at-least-32-characters!',
      BETTER_AUTH_URL: 'http://localhost:3333',
      WEB_URL: 'http://localhost:5173',
    },
  },
})
