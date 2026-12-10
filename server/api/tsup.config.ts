import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node24',
  clean: true,
  sourcemap: true,
  // contracts é exportado como TS puro, então precisa ser embutido no bundle
  noExternal: ['@cowrite/contracts'],
})
