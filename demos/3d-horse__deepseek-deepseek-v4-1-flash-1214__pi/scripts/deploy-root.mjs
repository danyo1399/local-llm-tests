// Copies the production build into the project root so the repository can be
// hosted directly as a static site (serve index.html from the root folder).
import { copyFileSync, cpSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');

if (!existsSync(path.join(distDir, 'index.html'))) {
  console.error('No dist/index.html found — run `vite build` first.');
  process.exit(1);
}

for (const dir of ['assets', 'fonts']) {
  const src = path.join(distDir, dir);
  const dst = path.join(rootDir, dir);
  if (existsSync(src)) {
    rmSync(dst, { recursive: true, force: true });
    cpSync(src, dst, { recursive: true });
  }
}
copyFileSync(path.join(distDir, 'index.html'), path.join(rootDir, 'index.html'));
console.log('Static site ready at project root: index.html, assets/, fonts/');
