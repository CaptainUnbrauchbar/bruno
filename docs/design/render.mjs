// Renders one artboard of the design canvas (docs/design/canvas/project/*.dc.html) to a PNG with headless Chrome,
// so the screenshots in docs/design/screens can be made again after a change of the canvas files.
//
//   node docs/design/render.mjs <artboard> <width> <height> <screenshot name> [light]
//   e.g. node docs/design/render.mjs NeuerAuftrag 390 2209 12-new-job
//
// The artboards are Design Components of the canvas: this keeps their markup, puts the tokens of
// canvas/assets/orca.css (the OrcaSlicer look, docs/DESIGN.md) in place of the canvas' uploaded copy and fills the
// two tweaks (dark mode, accent: teal, the filled-control step of the mode).
// Chrome: CHROME or the usual Windows path. Fonts load from Google Fonts, as on the canvas.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [name, width, height, shot, light] = process.argv.slice(2);
if (!name || !width || !height || !shot) {
  console.error('usage: node docs/design/render.mjs <artboard> <width> <height> <screenshot name> [light]');
  process.exit(1);
}

const text = readFileSync(join(here, 'canvas', 'project', `${name}.dc.html`), 'utf8');
const helmet = (text.match(/<helmet>([\s\S]*?)<\/helmet>/) ?? [, ''])[1];
const body = (text.match(/<\/helmet>([\s\S]*?)<\/x-dc>/) ?? [, ''])[1]
  .replaceAll('{{mode}}', light ? '' : 'dark')
  .replaceAll('{{accent}}', light ? '#00786F' : '#00675B');
const css = pathToFileURL(join(here, 'canvas', 'assets', 'orca.css')).href;
const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><link rel="stylesheet" href="${css}">${helmet}</head><body>${body}</body></html>`;

const work = mkdtempSync(join(tmpdir(), 'design-render-'));
const page = join(work, 'page.html');
writeFileSync(page, html);
const out = join(here, 'screens', `${shot}.png`);
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
execFileSync(
  chrome,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--allow-file-access-from-files',
    `--user-data-dir=${join(work, 'profile')}`,
    `--window-size=${width},${height}`,
    '--virtual-time-budget=6000',
    `--screenshot=${out}`,
    pathToFileURL(page).href,
  ],
  { stdio: 'ignore' },
);
console.log(`wrote ${out}`);
