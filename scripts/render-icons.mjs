// scripts/render-icons.mjs
//
// Renders the PWA icons in public/icons/ from public/favicon.svg with a
// headless Chromium (Playwright). Run after changing the favicon:
//
//   npm run icons
//
// Set CHROMIUM_PATH to use an already installed Chromium; otherwise run
// `npx playwright install chromium` once.

import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = await readFile(path.join(ROOT, 'public/favicon.svg'), 'utf8');
const outDir = path.join(ROOT, 'public/icons');
await mkdir(outDir, { recursive: true });

// "any" icons use the rounded artwork as is. The maskable icon fills the
// whole square with the sky and keeps the artwork inside the central 80%
// safe zone, since launchers crop it to a circle or squircle.
const page = (size, maskable) => `<!doctype html><html><head><style>
  html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden;background:${maskable ? '#0b1a3a' : 'transparent'}}
  .wrap{width:${size}px;height:${size}px;display:grid;place-items:center;
    ${maskable ? 'background:linear-gradient(#030712,#0b1a3a 60%,#1b2d5c)' : ''}}
  svg{width:${maskable ? Math.round(size * 0.72) : size}px;height:${maskable ? Math.round(size * 0.72) : size}px;display:block}
</style></head><body><div class="wrap">${svg}</div></body></html>`;

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon-180.png', size: 180, maskable: true },
];

// Chromium refuses to start as root (for example in a container) unless its
// own sandbox is turned off; everyone else keeps it.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: process.getuid?.() === 0 ? ['--no-sandbox'] : [],
});
try {
  for (const { file, size, maskable } of targets) {
    const context = await browser.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    const tab = await context.newPage();
    await tab.setContent(page(size, maskable));
    await tab.screenshot({ path: path.join(outDir, file), omitBackground: !maskable });
    await context.close();
    console.log(`Wrote public/icons/${file}`);
  }
} finally {
  await browser.close();
}
