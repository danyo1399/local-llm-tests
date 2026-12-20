import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // The Vite source root lives in src/; the production-ready static site is
  // emitted to the project root by scripts/deploy-root.mjs.
  root: path.resolve(rootDir, 'src'),
  publicDir: path.resolve(rootDir, 'public'),
  base: './',
  server: {
    host: '0.0.0.0',
    fs: { allow: [rootDir] },
  },
  preview: { host: '0.0.0.0' },
  build: {
    target: 'es2020',
    outDir: path.resolve(rootDir, 'dist'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
  },
});
