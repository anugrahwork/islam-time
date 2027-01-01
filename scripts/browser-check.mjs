// scripts/browser-check.mjs
//
// Checks the production build in headless Chromium:
//   - every sky phase at 1280×800 and at 320×640: the right phase is shown,
//     no horizontal scrolling, zero CSP violations, zero console errors, no
//     request to any other origin, axe-core WCAG 2.2 AA, and a visible focus
//     outline on every Tab stop
//   - prefers-reduced-motion: no animations or transitions
//   - "Use my location" allowed and denied
//   - the live Qibla compass: no permission on load; iOS grant/deny and an
//     unsupported platform; the dial rotates to the heading, reaches the
//     "facing the Qibla" state, and stop() frees the sensor (leak sweep);
//     screenshots of the live compass at desktop and 320 px
//   - offline: install, go offline, reload and open a new tab, then search
//     worldwide (London, Makkah, Batam) with no network
// Screenshots go to docs/screenshots/ (dawn, day, sunset, night and the
// live compass) and, for all phases, to the folder in SCREENSHOT_DIR if set.
//
//   npm run build && npm run check:browser
//
// Set CHROMIUM_PATH to use an installed Chromium; otherwise run
// `npx playwright install chromium` once.

import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 4179);
const ORIGIN = `http://localhost:${PORT}`;
const URL_APP = `${ORIGIN}/islam-time/`;
const DOC_SHOTS = path.join(ROOT, 'docs/screenshots');
const EXTRA_SHOTS = process.env.SCREENSHOT_DIR ? path.resolve(process.env.SCREENSHOT_DIR) : null;
const axeSource = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

// Kota Batam, 1 January 2027 (WIB): Subuh 04:44, Terbit 06:02, Dzuhur 12:11,
// Ashar 15:35, Maghrib 18:12, Isya 19:26. One moment inside each phase.
const PHASE_TIMES = {
  dawn: '2027-01-01T04:20:00+07:00',
  sunrise: '2027-01-01T06:25:00+07:00',
  day: '2027-01-01T10:30:00+07:00',
  asr: '2027-01-01T16:05:00+07:00',
  sunset: '2027-01-01T17:58:00+07:00',
  night: '2027-01-01T21:10:00+07:00',
};
const DOC_PHASES = new Set(['dawn', 'day', 'sunset', 'night']);
const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 320, height: 640 },
};

const results = [];
const problems = [];
const check = (ok, label, detail = '') => {
  results.push({ ok, label, detail });
  if (!ok) problems.push(`${label}${detail ? `: ${detail}` : ''}`);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` (${detail})` : ''}`);
};

// Listens for CSP violations from the very first script on the page.
const WATCH_CSP = () => {
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => {
    window.__csp.push(`${e.violatedDirective} ${e.blockedURI || ''} ${e.sourceFile || ''}:${e.lineNumber || ''}`);
  });
};

async function startPreview() {
  const child = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('vite preview did not start')), 20000);
    child.stdout.on('data', (d) => {
      if (String(d).includes(String(PORT))) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on('exit', (code) => reject(new Error(`vite preview exited with ${code}`)));
  });
  return child;
}

function watchPage(page) {
  const log = { console: [], external: [], failed: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') log.console.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => log.console.push(`pageerror: ${err.message}`));
  page.on('request', (req) => {
    if (!req.url().startsWith(ORIGIN)) log.external.push(req.url());
  });
  page.on('requestfailed', (req) => log.failed.push(`${req.url()} ${req.failure()?.errorText}`));
  return log;
}

// Every control a keyboard user should reach: links, buttons, fields and
// one stop per radio group (arrow keys move inside the group).
const EXPECTED_STOPS = () => {
  const els = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')].filter(
    (el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0
  );
  const groups = new Set();
  return els.filter((el) => {
    if (el.type !== 'radio') return true;
    if (groups.has(el.name)) return false;
    groups.add(el.name);
    return true;
  }).length;
};

async function focusStops(page, max = 60) {
  const stops = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        key: `${el.tagName}#${el.id}|${el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30)}`,
        outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2,
        inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
      };
    });
    if (!info) break;
    if (stops.length && stops[0].key === info.key) break; // wrapped around
    stops.push(info);
  }
  return stops;
}

// axe-core cannot judge text over the sky (gradient, glass blur, SVG), so
// this measures it: record each text colour, make the text transparent,
// screenshot what is left behind it, and compare the text colour with every
// background pixel. The worst pixel counts. Large text (24px, or 18.66px
// bold) needs 3:1, other text 4.5:1. Text colours are changed through the
// CSSOM, which the CSP allows.
async function skyTextContrast(page) {
  const items = await page.evaluate(() => {
    const root = document.documentElement;
    window.__savedInk = ['--ink', '--ink-muted', '--accent'].map((v) => [v, root.style.getPropertyValue(v)]);
    root.style.transition = 'none';
    const out = [];
    for (const el of document.querySelectorAll('.sky *')) {
      if (el.closest('.sr-only')) continue;
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize);
      // The boxes of the element's own text runs, not its padding.
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          if (r.width < 4 || r.height < 4) continue;
          out.push({
            text: node.textContent.trim().slice(0, 28),
            color: cs.color,
            large: size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700),
            rect: { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height },
          });
        }
      }
    }
    for (const [v] of window.__savedInk) root.style.setProperty(v, 'transparent');
    return out;
  });
  const shot = await page.screenshot({ fullPage: true, animations: 'disabled' });
  const result = await page.evaluate(
    async ({ bytes, items }) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      const lum = ([r, g, b]) => {
        const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const scale = bitmap.width / document.documentElement.clientWidth;
      return items.map((item) => {
        const rgb = item.color.match(/[\d.]+/g).slice(0, 3).map(Number);
        const fg = lum(rgb);
        // Inset by 2px so a panel's own border is not read as the background.
        const x = Math.round((item.rect.x + 2) * scale);
        const y = Math.round((item.rect.y + 2) * scale);
        const w = Math.max(1, Math.round((item.rect.width - 4) * scale));
        const h = Math.max(1, Math.round((item.rect.height - 4) * scale));
        const data = ctx.getImageData(x, y, w, h).data;
        let lowest = Infinity;
        for (let i = 0; i < data.length; i += 4) lowest = Math.min(lowest, ratio(fg, lum([data[i], data[i + 1], data[i + 2]])));
        return { ...item, lowest };
      });
    },
    { bytes: [...shot], items }
  );
  await page.evaluate(() => {
    const root = document.documentElement;
    for (const [v, value] of window.__savedInk) root.style.setProperty(v, value);
    root.style.removeProperty('transition');
  });
  const failing = result.filter((r) => r.lowest < (r.large ? 3 : 4.5)).map((r) => `"${r.text}" ${r.lowest.toFixed(2)}:1`);
  return { count: result.length, lowest: Math.min(...result.map((r) => r.lowest)), failing };
}

async function phaseChecks(browser) {
  await mkdir(DOC_SHOTS, { recursive: true });
  if (EXTRA_SHOTS) await mkdir(EXTRA_SHOTS, { recursive: true });
  for (const [phase, time] of Object.entries(PHASE_TIMES)) {
    for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
      const label = `${phase} @ ${vpName}`;
      // Service workers allowed, as in real use, so registering one is
      // covered by the CSP and console checks too.
      const context = await browser.newContext({ viewport, timezoneId: 'Asia/Jakarta', locale: 'en-US' });
      await context.addInitScript(WATCH_CSP);
      const page = await context.newPage();
      const log = watchPage(page);
      await page.clock.setFixedTime(new Date(time));
      await page.goto(URL_APP, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-prayer="isha"]');
      await page.evaluate(() => document.fonts.ready);
      const sw = await page.evaluate(() =>
        Promise.race([
          navigator.serviceWorker.ready.then((r) => r.active?.state ?? 'none'),
          new Promise((resolve) => setTimeout(() => resolve('not registered'), 10000)),
        ])
      );
      check(sw === 'activated', `${label}: service worker registered under the CSP`, sw);

      const shown = await page.evaluate(() => document.documentElement.dataset.phase);
      check(shown === phase, `${label}: theme follows the prayer phase`, `shown ${shown}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(overflow <= 0, `${label}: no horizontal scrolling`, `scrollWidth - width = ${overflow}`);
      const times = await page.$$eval('[data-prayer]', (rows) => rows.map((r) => r.textContent));
      check(times.length === 6, `${label}: six times listed`, times.map((t) => t.replace(/\s+/g, ' ')).join(' | '));

      // docs/screenshots keeps the first screen; SCREENSHOT_DIR also gets
      // the whole page at 320 px.
      const shotName = `${phase}-${vpName}.png`;
      if (DOC_PHASES.has(phase)) {
        await page.screenshot({ path: path.join(DOC_SHOTS, shotName), animations: 'disabled' });
      }
      if (EXTRA_SHOTS) {
        await page.screenshot({ path: path.join(EXTRA_SHOTS, shotName), animations: 'disabled' });
        if (vpName === 'mobile') {
          await page.screenshot({ path: path.join(EXTRA_SHOTS, `${phase}-mobile-full.png`), fullPage: true, animations: 'disabled' });
        }
      }

      const csp = await page.evaluate(() => window.__csp);
      check(csp.length === 0, `${label}: 0 CSP violations`, csp.join('; '));
      check(log.console.length === 0, `${label}: no console errors or warnings`, log.console.join('; '));
      check(log.external.length === 0, `${label}: no requests to other origins`, log.external.join(', '));

      const expectedStops = await page.evaluate(EXPECTED_STOPS);
      const stops = await focusStops(page);
      const noOutline = stops.filter((s) => !s.outline || !s.inView).map((s) => s.key);
      check(
        stops.length === expectedStops && noOutline.length === 0,
        `${label}: all ${expectedStops} controls reachable by Tab, each with a visible focus outline in view`,
        `${stops.length} reached${noOutline.length ? `; not visible: ${noOutline.join(', ')}` : ''}`
      );

      await page.evaluate(axeSource);
      const axe = await page.evaluate(async () => {
        const r = await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
        });
        return {
          violations: r.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`),
          incomplete: r.incomplete.map((v) => `${v.id} (${v.nodes.length})`),
        };
      });
      check(axe.violations.length === 0, `${label}: axe-core WCAG 2.2 AA, 0 violations`, axe.violations.join('; '));
      if (axe.incomplete.length) console.log(`     axe needs review: ${axe.incomplete.join(', ')}`);

      const sky = await skyTextContrast(page);
      check(
        sky.failing.length === 0,
        `${label}: text on the sky measured from rendered pixels meets AA (${sky.count} elements, lowest ${sky.lowest.toFixed(2)}:1)`,
        sky.failing.join('; ')
      );
      await context.close();
    }
  }
}

async function reducedMotionCheck(browser) {
  const context = await browser.newContext({ viewport: VIEWPORTS.desktop, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(PHASE_TIMES.night));
  await page.goto(URL_APP, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-prayer="isha"]');
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true');
  const state = await page.evaluate(() => ({
    animations: document.getAnimations().length,
    htmlTransition: getComputedStyle(document.documentElement).transitionDuration,
    ring: getComputedStyle(document.querySelector('.countdown-progress')).transitionDuration,
    twinkle: getComputedStyle(document.querySelector('.twinkle')).animationName,
  }));
  check(
    state.animations === 0 && /^0s(, 0s)*$/.test(state.htmlTransition) && state.ring === '0s' && state.twinkle === 'none',
    'prefers-reduced-motion: no animations or transitions',
    JSON.stringify(state)
  );
  // Switching the theme by hand is instant too.
  await page.selectOption('#setting-theme', 'day');
  const animationsAfter = await page.evaluate(() => document.getAnimations().length);
  check(animationsAfter === 0, 'prefers-reduced-motion: switching theme starts no transition', `${animationsAfter} running`);
  await context.close();

  const moving = await browser.newContext({ viewport: VIEWPORTS.desktop, serviceWorkers: 'block' });
  const p2 = await moving.newPage();
  await p2.clock.setFixedTime(new Date(PHASE_TIMES.night));
  await p2.goto(URL_APP, { waitUntil: 'networkidle' });
  await p2.waitForFunction(() => document.documentElement.dataset.ready === 'true');
  await p2.selectOption('#setting-theme', 'day');
  const transitions = await p2.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSTransition).length);
  check(transitions > 0, 'without reduced motion: changing the sky animates smoothly', `${transitions} transitions running`);
  await moving.close();
}

async function geolocationChecks(browser) {
  // Allowed: the position is rounded and the times follow it.
  const allowed = await browser.newContext({
    viewport: VIEWPORTS.mobile,
    timezoneId: 'Asia/Jakarta',
    permissions: ['geolocation'],
    geolocation: { latitude: -6.200123, longitude: 106.816666 },
    serviceWorkers: 'block',
  });
  await allowed.addInitScript(WATCH_CSP);
  let page = await allowed.newPage();
  await page.clock.setFixedTime(new Date(PHASE_TIMES.day));
  await page.goto(URL_APP, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Use my location' }).click();
  await page.getByText('6.20° S, 106.82° E').first().waitFor();
  const announced = await page.locator('[role="status"][aria-live="polite"]').textContent();
  check(/Location set to your location, 6\.20° S, 106\.82° E/.test(announced), 'geolocation allowed: place and announcement', announced);
  const stored = await page.evaluate(() => localStorage.getItem('islam-time:place'));
  check(stored.includes('-6.2') && stored.includes('106.82') && !stored.includes('200123'), 'geolocation allowed: only rounded coordinates stored', stored);
  await page.reload({ waitUntil: 'networkidle' });
  check(await page.getByText('6.20° S, 106.82° E').first().isVisible(), 'geolocation allowed: remembered after reload');
  check((await page.evaluate(() => window.__csp)).length === 0, 'geolocation allowed: 0 CSP violations');
  await allowed.close();

  // Denied: a message, and the times on screen stay.
  const denied = await browser.newContext({ viewport: VIEWPORTS.mobile, timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  page = await denied.newPage();
  await page.clock.setFixedTime(new Date(PHASE_TIMES.day));
  await page.goto(URL_APP, { waitUntil: 'networkidle' });
  const before = await page.$$eval('[data-prayer]', (rows) => rows.map((r) => r.textContent));
  await page.getByRole('button', { name: 'Use my location' }).click();
  const alert = page.getByRole('alert');
  await alert.waitFor();
  const message = await alert.textContent();
  const after = await page.$$eval('[data-prayer]', (rows) => rows.map((r) => r.textContent));
  check(/blocked/.test(message) && JSON.stringify(before) === JSON.stringify(after), 'geolocation denied: message shown, times unchanged', message);
  await denied.close();
}

// A fake iOS-style DeviceOrientationEvent installed before the app scripts
// run: requestPermission answers `permission`, and window.__fireCompass
// dispatches deviceorientation readings with the given properties.
const FAKE_COMPASS = (permission) => {
  window.__compassPermissionCalls = 0;
  window.__compassPermissionAnswer = permission;
  window.__fireCompass = (props) => {
    const event = new Event('deviceorientation');
    for (const [key, value] of Object.entries(props)) Object.defineProperty(event, key, { value });
    window.dispatchEvent(event);
  };
  const DOE = class {
    static requestPermission() {
      window.__compassPermissionCalls += 1;
      return Promise.resolve(permission);
    }
  };
  Object.defineProperty(window, 'DeviceOrientationEvent', { value: DOE, configurable: true });
};

async function compassChecks(browser) {
  // Granted (iOS): no prompt on load, the dial goes live on tap, turns and
  // screenshots freeze a live state; stop() frees the sensor listener.
  const context = await browser.newContext({
    viewport: VIEWPORTS.desktop,
    timezoneId: 'Asia/Jakarta',
    serviceWorkers: 'block',
  });
  await context.addInitScript(WATCH_CSP);
  // Playwright hands the init script its arg verbatim: the string, not an array.
  await context.addInitScript(FAKE_COMPASS, 'granted');
  let page = await context.newPage();
  const log = watchPage(page);
  await page.clock.setFixedTime(new Date(PHASE_TIMES.day));
  await page.goto(URL_APP, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-prayer="isha"]');
  const dial = page.locator('[data-qibla-dial]');
  check((await page.evaluate(() => window.__compassPermissionCalls)) === 0, 'compass: no permission asked on page load');
  check((await dial.getAttribute('data-live')) === null, 'compass: the dial is static until tapped');

  await page.getByRole('button', { name: 'Use phone compass' }).click();
  await page.waitForFunction(() => window.__compassPermissionCalls === 1);
  await page.evaluate(() => window.__fireCompass({ webkitCompassHeading: 250, alpha: 250, absolute: false }));
  await dial.waitFor({ state: 'attached' });
  try {
    await page.waitForFunction(() => document.querySelector('[data-qibla-dial]')?.getAttribute('data-live') === 'true', null, { timeout: 8000 });
  } catch (error) {
    const diag = await page.evaluate(() => ({
      status: document.querySelector('[data-status]')?.getAttribute('data-status') ?? null,
      statusText: document.querySelector('[data-status]')?.textContent ?? null,
      buttons: [...document.querySelectorAll('button')].map((b) => b.textContent.trim()),
      permissionCalls: window.__compassPermissionCalls,
      permissionAnswer: window.__compassPermissionAnswer,
      live: document.querySelector('[data-qibla-dial]')?.getAttribute('data-live') ?? null,
      heading: document.querySelector('[data-qibla-dial]')?.getAttribute('data-heading') ?? null,
    }));
    console.log('compass diag:', JSON.stringify(diag, null, 2));
    console.log('compass console:', log.console.join(' | '));
    throw error;
  }
  check((await dial.getAttribute('data-heading')) === '250.0', 'compass: iOS granted, heading 250° rotates the dial');
  check((await page.getByText(/Phone heading 250° true north/).isVisible()), 'compass: live heading is named on the page');

  // Facing the Qibla at Kota Batam (bearing 293.08°).
  await page.evaluate(() => window.__fireCompass({ webkitCompassHeading: 293.08, alpha: 293.08, absolute: false }));
  await page.getByText('You are facing the Qibla.').waitFor();
  check(true, 'compass: facing the Qibla state');
  await page.screenshot({ path: path.join(DOC_SHOTS, 'qibla-live-desktop.png'), animations: 'disabled' });
  await page.locator('#qibla').screenshot({ path: path.join(DOC_SHOTS, 'qibla-live-card.png'), animations: 'disabled' });
  if (EXTRA_SHOTS) await page.screenshot({ path: path.join(EXTRA_SHOTS, 'qibla-live-desktop.png'), animations: 'disabled' });

  // Stop: the sensor listener is removed, so later readings change nothing.
  await page.getByRole('button', { name: 'Stop compass' }).click();
  await page.getByRole('button', { name: 'Use phone compass' }).waitFor();
  await page.evaluate(() => window.__fireCompass({ webkitCompassHeading: 100, alpha: 100, absolute: false }));
  check((await dial.getAttribute('data-live')) === null, 'compass: stop() ends readings, and the dial is static again');

  // Start/stop three times: nothing accumulates (leak sweep).
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Use phone compass' }).click();
    const expectedCalls = 2 + i;
    try {
      await page.waitForFunction((expected) => window.__compassPermissionCalls === expected, expectedCalls, { timeout: 5000 });
    } catch (error) {
      const diag = await page.evaluate(() => ({
        permissionCalls: window.__compassPermissionCalls,
        status: document.querySelector('[data-status]')?.getAttribute('data-status') ?? null,
        buttons: [...document.querySelectorAll('button')].map((b) => b.textContent.trim()),
      }));
      console.log('loop diag i=', i, JSON.stringify(diag));
      throw error;
    }
    await page.evaluate((heading) => window.__fireCompass({ webkitCompassHeading: heading, alpha: heading, absolute: false }), 300 - i);
    await page.waitForFunction(() => document.querySelector('[data-qibla-dial]')?.getAttribute('data-live') === 'true');
    await page.getByRole('button', { name: 'Stop compass' }).click();
    await page.getByRole('button', { name: 'Use phone compass' }).waitFor();
  }
  check(true, 'compass: three start/stop cycles with no errors');
  check((await page.evaluate(() => window.__csp)).length === 0, 'compass: 0 CSP violations');
  // The one warning is Playwright's own: it blocks the service-worker
  // registration in this context on purpose.
  const ownWarnings = log.console.filter((m) => m.includes('Service Worker registration blocked'));
  const appWarnings = log.console.filter((m) => !m.includes('Service Worker registration blocked'));
  check(appWarnings.length === 0, 'compass: no console errors or warnings (beyond Playwright blocking the worker)', ownWarnings.length ? ownWarnings.join('; ') : '');
  check(log.external.length === 0, 'compass: no requests to other origins', log.external.join(', '));

  // The same flow fits the 320 px phone viewport, and its screenshot is kept.
  const mobile = await browser.newContext({ viewport: VIEWPORTS.mobile, timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  await mobile.addInitScript(WATCH_CSP);
  await mobile.addInitScript(FAKE_COMPASS, 'granted');
  const mp = await mobile.newPage();
  await mp.clock.setFixedTime(new Date(PHASE_TIMES.day));
  await mp.goto(URL_APP, { waitUntil: 'networkidle' });
  await mp.getByRole('button', { name: 'Use phone compass' }).click();
  await mp.waitForFunction(() => window.__compassPermissionCalls === 1);
  await mp.evaluate(() => window.__fireCompass({ webkitCompassHeading: 293.08, alpha: 293.08, absolute: false }));
  await mp.getByText('You are facing the Qibla.').waitFor();
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(overflow <= 0, 'compass @ mobile: no horizontal scrolling at 320 px', `scrollWidth - width = ${overflow}`);
  await mp.screenshot({ path: path.join(DOC_SHOTS, 'qibla-live-mobile.png'), animations: 'disabled' });
  if (EXTRA_SHOTS) await mp.screenshot({ path: path.join(EXTRA_SHOTS, 'qibla-live-mobile.png'), animations: 'disabled' });
  await mobile.close();
  await context.close();

  // Denied (iOS): a friendly message, the dial stays fixed.
  const denied = await browser.newContext({ viewport: VIEWPORTS.mobile, timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  await denied.addInitScript(FAKE_COMPASS, 'denied');
  let dp = await denied.newPage();
  await dp.clock.setFixedTime(new Date(PHASE_TIMES.day));
  await dp.goto(URL_APP, { waitUntil: 'networkidle' });
  await dp.getByRole('button', { name: 'Use phone compass' }).click();
  await dp.locator('[data-status="denied"]').waitFor();
  check((await dp.locator('[data-status="denied"]').textContent()).includes('permission was denied'), 'compass denied: friendly message');
  check((await dp.locator('[data-qibla-dial]').getAttribute('data-live')) === null, 'compass denied: dial stays fixed');
  await denied.close();

  // Unsupported: a page with no DeviceOrientationEvent at all (a plain
  // desktop browser without motion sensors).
  const unsupported = await browser.newContext({ viewport: VIEWPORTS.desktop, timezoneId: 'Asia/Jakarta', serviceWorkers: 'block' });
  await unsupported.addInitScript(() => {
    try {
      Object.defineProperty(window, 'DeviceOrientationEvent', { value: undefined, configurable: true });
    } catch {
      // Not configurable: leave whatever the browser has.
    }
  });
  dp = await unsupported.newPage();
  await dp.clock.setFixedTime(new Date(PHASE_TIMES.day));
  await dp.goto(URL_APP, { waitUntil: 'networkidle' });
  await dp.getByRole('button', { name: 'Use phone compass' }).click();
  await dp.locator('[data-status="unsupported"]').waitFor();
  check((await dp.locator('[data-status="unsupported"]').textContent()).includes('no compass sensor'), 'compass unsupported: friendly message');
  await unsupported.close();
}

async function offlineCheck(browser) {
  const context = await browser.newContext({ viewport: VIEWPORTS.mobile, timezoneId: 'Asia/Jakarta' });
  await context.addInitScript(WATCH_CSP);
  const page = await context.newPage();
  const log = watchPage(page);
  await page.goto(URL_APP, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The first visit installs the worker; the next load is controlled by it.
  await page.reload({ waitUntil: 'networkidle' });
  const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
  check(controlled, 'offline: service worker installed and controlling the page');
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(keys.find((k) => k.startsWith('islam-time-')));
    return (await cache.keys()).map((r) => new URL(r.url).pathname);
  });
  check(cached.some((p) => p.includes('worldSearch')), 'offline: worldwide city list precached', `${cached.length} files cached`);

  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-prayer="isha"]');
  const rows = await page.$$eval('[data-prayer]', (r) => r.length);
  check(rows === 6, 'offline: reload shows the prayer times');

  const reopened = await context.newPage();
  await reopened.goto(URL_APP, { waitUntil: 'load' });
  await reopened.waitForSelector('[data-prayer="isha"]');
  // Worldwide search, offline: an English city, a city in its own script,
  // and an Indonesian region with Kemenag's coordinates.
  const combobox = reopened.getByRole('combobox', { name: /Search a city/ });
  await combobox.fill('london');
  await reopened.getByRole('option', { name: /London/ }).first().waitFor();
  await reopened.getByRole('option', { name: /London/ }).first().click();
  await reopened.getByText(/United Kingdom/).first().waitFor();
  check(true, 'offline: searching "london" finds London, United Kingdom');
  const londonMethod = await reopened.getByText(/Automatic by country/).first().textContent();
  check(/Moonsighting Committee Worldwide/.test(londonMethod), 'offline: automatic method names the picked method for the UK', londonMethod);

  await combobox.fill('makkah');
  await reopened.getByRole('option', { name: /Makkah/ }).first().waitFor();
  await reopened.getByRole('option', { name: /Makkah/ }).first().click();
  await reopened.getByText(/Saudi Arabia/).first().waitFor();
  check(true, 'offline: searching "makkah" finds Makkah, Saudi Arabia');

  await combobox.fill('batam');
  await reopened.getByRole('option', { name: /Kota Batam/ }).first().waitFor();
  await reopened.getByRole('option', { name: /Kota Batam/ }).first().click();
  await reopened.getByText(/Kepulauan Riau, Indonesia/).first().waitFor();
  check(true, 'offline: searching "batam" finds the Kemenag Kota Batam');
  const csp = [...(await page.evaluate(() => window.__csp)), ...(await reopened.evaluate(() => window.__csp))];
  check(csp.length === 0, 'offline: 0 CSP violations', csp.join('; '));
  check(log.external.length === 0, 'offline: no requests to other origins', log.external.join(', '));
  await context.close();
}

const preview = await startPreview();
// Chromium refuses to start as root (for example in a container) unless its
// own sandbox is turned off; everyone else keeps it.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: process.getuid?.() === 0 ? ['--no-sandbox'] : [],
});
try {
  await phaseChecks(browser);
  await reducedMotionCheck(browser);
  await geolocationChecks(browser);
  await compassChecks(browser);
  await offlineCheck(browser);
} finally {
  await browser.close();
  preview.kill();
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} checks passed`);
if (problems.length) {
  console.log(problems.map((p) => ` - ${p}`).join('\n'));
  process.exit(1);
}
