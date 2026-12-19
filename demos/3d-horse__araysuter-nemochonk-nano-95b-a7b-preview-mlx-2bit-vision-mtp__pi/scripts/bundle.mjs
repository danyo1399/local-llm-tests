import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const bundlePath = '/tmp/equus-horse.bundle.js';
const result = spawnSync('node_modules/.bin/esbuild', [
  'src/main.js',
  '--bundle',
  '--format=iife',
  `--outfile=${bundlePath}`
]);

if (result.error) throw result.error;
if (result.status !== 0) {
  throw new Error(`Bundling failed with exit status ${result.status}`);
}

const bundle = readFileSync(bundlePath, 'utf8');
if (bundle.includes('</script>')) {
  throw new Error('Bundle contains a script-closing sequence and cannot be embedded safely');
}

const css = readFileSync('src/style.css', 'utf8');
const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="An interactive Three.js study of a horse." />
    <title>Equus — Interactive horse study</title>
    <style>
${css}
    </style>
  </head>
  <body>
    <main id="stage" aria-label="Interactive 3D horse. Drag to orbit and scroll to zoom."></main>

    <header class="masthead">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">E</span>
        <div>
          <p class="kicker">Field study / 01</p>
          <h1>Equus</h1>
        </div>
      </div>
      <p class="edition">Three.js / real-time</p>
    </header>

    <section class="control-card" aria-label="Horse controls">
      <p class="kicker">Interactive specimen</p>
      <h2>Coat &amp; movement</h2>
      <div class="swatches" role="group" aria-label="Coat color">
        <button class="swatch is-active" data-coat="#8a5a3c" aria-label="Chestnut coat" aria-pressed="true"></button>
        <button class="swatch" data-coat="#b7b0a4" aria-label="Pale coat" aria-pressed="false"></button>
        <button class="swatch" data-coat="#3f4640" aria-label="Charcoal coat" aria-pressed="false"></button>
      </div>
      <div class="actions">
        <button id="gait" class="action" aria-pressed="false">Let it walk</button>
        <button id="reset" class="action action-quiet">Reset view</button>
      </div>
    </section>

    <footer class="hint">
      <span class="hint-line" aria-hidden="true"></span>
      <p>Drag to orbit <span>·</span> Scroll to zoom</p>
    </footer>

    <script>
${bundle}
    </script>
  </body>
</html>
`;

writeFileSync('index.html', html);
console.log('Bundled root index.html');
