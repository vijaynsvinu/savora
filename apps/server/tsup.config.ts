import { defineConfig } from 'tsup';

// Bundles the server and the workspace packages it uses into dist/.
// npm packages stay external and are installed in the Docker image.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: [/^@savora\//],
});
