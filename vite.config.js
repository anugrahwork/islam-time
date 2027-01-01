// vite.config.js
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';

async function listFiles(dir, prefix = '') {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      return entry.isDirectory() ? listFiles(path.join(dir, entry.name), rel) : [rel];
    })
  );
  return files.flat().sort();
}

// Fills the placeholders in dist/sw.js (copied from public/sw.js) with the
// hashed files Vite just wrote and a build id, so the service worker can
// precache the exact JS/CSS/fonts of this build for offline use.
function serviceWorkerPrecache() {
  let outDir;
  return {
    name: 'islam-time-sw-precache',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async writeBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter((file) => file.startsWith('assets/'))
        .sort();

      // The build id changes whenever any output file changes.
      const hash = createHash('sha256');
      for (const file of await listFiles(outDir)) {
        if (file === 'sw.js') continue;
        hash.update(file);
        hash.update(await readFile(path.join(outDir, file)));
      }
      const buildId = hash.digest('hex').slice(0, 12);

      const swPath = path.join(outDir, 'sw.js');
      const source = await readFile(swPath, 'utf8');
      const idMark = /\/\* build:id \*\/ '[^']*'/;
      const assetsMark = /\/\* build:assets \*\/ \[\]/;
      if (!idMark.test(source) || !assetsMark.test(source)) {
        this.error('public/sw.js is missing its /* build:id */ or /* build:assets */ placeholder');
      }
      await writeFile(
        swPath,
        source
          .replace(idMark, JSON.stringify(buildId))
          .replace(assetsMark, JSON.stringify(assets))
      );
    },
  };
}

// The Content-Security-Policy in index.html protects the built site. The
// dev server injects CSS through inline <style> tags, which that policy
// blocks, so the tag is removed while developing only.
function stripCspInDev() {
  return {
    name: 'islam-time-strip-csp-in-dev',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(/\s*<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/, '');
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), react(), serviceWorkerPrecache(), stripCspInDev()],
  base: '/islam-time/',
  build: {
    // Same browser targets as the other apps in this family.
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
    // The polyfill would fetch() module preloads, which the CSP's
    // connect-src 'none' forbids. Browsers without modulepreload just skip it.
    modulePreload: { polyfill: false },
  },
  test: {
    include: ['tests/**/*.test.{js,jsx}'],
    environment: 'node',
    setupFiles: ['tests/setup.js'],
  },
});
