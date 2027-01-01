// Islam Time service worker: app shell only.
//
// What it does: saves the app's own files (HTML, JS, CSS, fonts, icons and
// the city list) on the device so the installed app opens instantly and
// keeps working offline. Prayer times are calculated on the device, so
// offline means fully working, not a stale copy.
//
// What it never does: talk to another origin, or store anything personal.
// The app makes no network requests of its own.
//
// The build (see vite.config.js) replaces the two placeholders below with a
// build id and the list of hashed files in assets/. Each deploy therefore
// gets its own cache, and the old one is deleted when the new worker starts.

const BUILD_ID = /* build:id */ 'dev';
const BUILT_ASSETS = /* build:assets */ [];

const CACHE_PREFIX = 'islam-time-';
const CACHE = `${CACHE_PREFIX}v1-${BUILD_ID}`;

// URLs are relative to this file, i.e. to the app's base path.
const SHELL_URL = new URL('./', self.location).href;
const SHELL_PATHS = [new URL('./', self.location).pathname, new URL('index.html', self.location).pathname];
const ASSETS_PATH = new URL('assets/', self.location).pathname;
// Lookups ignore Vary: servers may send "Vary: Origin", and the page's
// crossorigin script/CSS requests would then miss files saved by the worker.
// Safe here because every cached URL belongs to exactly one build.
const MATCH_OPTIONS = { ignoreVary: true };

const PRECACHE = [
  './',
  'manifest.webmanifest',
  'favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon-180.png',
  ...BUILT_ASSETS,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // 'reload' skips the HTTP cache, so the shell and the asset list
      // always come from the same deploy.
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Saving a copy must never break the response (quota full, storage off).
function saveCopy(event, key, response) {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.put(key, response))
      .catch(() => {})
  );
}

// HTML: network first so a new deploy shows up right away; offline, fall
// back to the saved shell. Any in-scope address opens the shell.
async function networkFirstPage(event, url) {
  try {
    const response = await fetch(event.request);
    const isHtml = (response.headers.get('content-type') || '').includes('text/html');
    if (response.ok && isHtml && SHELL_PATHS.includes(url.pathname)) {
      saveCopy(event, SHELL_URL, response.clone());
    }
    return response;
  } catch (error) {
    const shell = await caches.match(SHELL_URL, MATCH_OPTIONS);
    if (shell) return shell;
    throw error;
  }
}

// Hashed files never change, and the other static files are saved per
// build, so the cache answers first.
async function cacheFirst(event) {
  const cached = await caches.match(event.request, MATCH_OPTIONS);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response.ok) saveCopy(event, event.request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Only same-origin GET requests (the app's own files).
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(event, url));
  } else if (url.pathname.startsWith(ASSETS_PATH) || PRECACHE.some((p) => new URL(p, self.location).pathname === url.pathname)) {
    event.respondWith(cacheFirst(event));
  }
});
