# Islam Time: architecture

A static Vite + React app in plain JavaScript, styled with Tailwind CSS 4.
There is no backend, no API, no build-time secret, and the page makes no
network request of its own: prayer times, the Qibla, the Hijri date and the
worldwide city search all run on the device.

## Component tree

```
App
├── SkyScene                the hero: sky gradient, stars, crescent, sun, glow, Mosque
│   ├── CountdownRing       next prayer, Arabic name, live countdown, ring
│   └── (place and dates)   place, zone, Gregorian and Hijri date
├── Card "Prayer times"     PrayerList: six times, next one highlighted
├── QiblaCard               live phone compass and bearing dial, degrees, distance
├── LocationPanel           current place, "Use my location", CitySearch
├── SettingsPanel           method, Asr madhab, theme
└── footer                  "No ads. No account. No tracking." and sources
```

`App` owns the state (settings, place, locating, location error, the
screen-reader announcement) and a clock (`hooks/useNow.js`) that ticks on
every whole second and immediately when the tab becomes visible again.
Everything else is derived on each tick:

1. **Date at the place**: `zonedDate(now, place.timeZone)`. Yesterday, today
   and tomorrow are calculated once per date, place and setting.
2. **Times**: `calculateTimes(place, date, { method, madhab })` in
   `services/prayerTimes.js` (see `docs/calculation.md`). The default
   "Automatic by country" method is resolved against the place's country
   (`resolveMethodId`) before the daily times are calculated; the app always
   says which method it picked.
3. **Next and previous time**: `services/schedule.js`. After Isha the next
   time is tomorrow's Fajr; before Fajr the ring starts from last night's
   Isha. A time counts as begun from its exact minute.
4. **Sky phase**: `skyPhaseAt(now, todayTimes)` in `services/sky.js`, unless
   a theme is picked by hand.
5. **Theme**: `applyTheme(phase)` in `services/themes.js` writes the phase's
   palette to CSS custom properties on `<html>` before the first paint.

## Services

`services/` is plain JavaScript with no React and no DOM (except
`applyTheme`), so it is easy to test:

| File | What it does |
|---|---|
| `prayerTimes.js` | adhan wrapper; Kemenag RI, "Automatic by country", the other methods |
| `schedule.js` | next/previous time, countdown text, ring progress |
| `sky.js` | the six sky phases and their boundaries |
| `themes.js` | one palette per phase; `applyTheme` |
| `hijri.js` | Kalender Hijriah Indonesia table, Umm al-Qura fallback |
| `qibla.js` | bearing (adhan), distance, compass words |
| `geolocation.js` | "Use my location": rounded position, typed errors |
| `places.js` | default place (Kota Batam), validation, labels |
| `worldSearch.js` | offline city search: the world (GeoNames) plus the 514 kabupaten/kota |
| `countryLookup.js` | the country of a position, from a bundled 1°×1° nearest-city grid |
| `compass.js` | phone orientation → true-north heading; iOS permission, no prompt on load |
| `magneticDeclination.js` | WMM2025 (NOAA NCEI/BGS), magnetic → true north; validated against all 112 official test values |
| `storage.js` | settings and place in localStorage, versioned and checked |
| `time.js` | calendar dates and clocks at a place's time zone |

### Worldwide city search and the country grid

`worldSearch.js` and its data (`data/worldCities.js`, about 12,200 places in
243 countries, roughly 213 kB gzipped) are a separate file that loads when
the search box is first used. The places come from the GeoNames cities15000
dataset (CC BY 4.0; each row keeps its country, region, time zone and a
population-rank bucket, and one short alternate name or the city's own
script name, so "Makkah" and "مكة" both find Mecca). Indonesia's GeoNames
cities are left out: the 514 Kemenag regions (`data/regions.js`) stand in
for them with Kemenag's coordinates and official time zones. The service
worker saves the chunk with everything else, so search works offline.

`data/countryGrid.js` labels every 1°×1° cell with the country of the
nearest city, compressed as run-length pairs. It answers "which country is
this position in?" with no network, which is what "Automatic by country"
uses for "My location". Near borders the label can belong to the
neighbouring country when the nearest big city sits there; the surrounding
methods usually agree (Singapore and Malaysia both use MUIS).

## Sky phases

| Phase | From | Until | Look |
|---|---|---|---|
| `night` | Isha | 1 hour before Fajr | midnight navy, crescent, twinkling stars, lit windows |
| `dawn` | 1 hour before Fajr | Sunrise | pre-dawn indigo to pink, fading stars and moon |
| `sunrise` | Sunrise | 1 hour after Sunrise (Dhuhr at the latest) | warm glow, low sun |
| `day` | end of sunrise | Asr | bright blue midday sky, white mosque, golden domes |
| `asr` | Asr | 1 hour before Maghrib (not before Asr) | warm late afternoon |
| `sunset` | 1 hour before Maghrib | Isha | orange and purple, sun setting behind the mosque |

Boundaries come from the day's times at the place, so the sky follows the
real prayers wherever the place is. Each boundary belongs to the phase it
starts. Dark phases (dawn, sunset, night) use gold accents.

Changing phase animates the registered colour properties: 2.4 s for the sky
and 1.2 s for text and panels, which keeps the moment of low contrast in the
middle of a light/dark switch short. The sun and moon glide to their new
places. Animations start one frame after the first paint, so opening the app
does not animate. With `prefers-reduced-motion: reduce` there are no
transitions, the stars do not twinkle and the countdown ring jumps.

## Accessibility

- Contrast: `tests/themes.test.js` checks every theme: text on cards, on
  the highlighted row, on the ground, and on the glass panels over every
  point of the sky gradient, the horizon glow, the sun, the moon and the
  stars (4.5:1); focus outline, input borders and the countdown ring (3:1).
  `scripts/browser-check.mjs` also measures text on the sky from rendered
  pixels and runs axe-core.
- Every control is reachable with Tab and has the same 3 px focus outline.
- The next prayer is marked with a border, a tint and a visible "Next"
  label, not by colour alone.
- One polite live region announces when the next prayer changes, when the
  place changes ("Location set to … Next prayer: …") and when times are
  recalculated; the announcement always names the method "Automatic by
  country" picked. Location and compass failures use friendly messages
  with `role="status"`/`role="alert"`. The countdown is a `role="timer"`,
  which screen readers do not read out every second.
- Arabic names are marked `lang="ar" dir="rtl"`; they repeat the English
  names, so they are hidden from screen readers.
- Works from 320 px wide; the browser check fails on horizontal scrolling.

## Qibla: the live compass and its fallback

The Qibla card shows the bearing in degrees, the compass direction and the
distance to the Kaaba on a static dial, and a "Use phone compass" button.
The dial is always there; the compass is an enhancement on top.

Tapping the button starts the live compass — the only moment the app asks,
and the only moment iOS shows its permission prompt (never on page load):

- **iOS (Safari 13+)**: `DeviceOrientationEvent.requestPermission()` is
  called from the tap handler; once granted, `deviceorientation` events
  carry `webkitCompassHeading`, which is already relative to true north.
- **Android and other browsers**: `deviceorientationabsolute` is used when
  the platform delivers it (it is absolute, i.e. true north); otherwise
  `deviceorientation` gives a magnetic heading, which
  `magneticDeclination.js` corrects with the official WMM2025 model (NOAA
  NCEI + British Geological Survey, coefficients dated 11/13/2024,
  valid 2025–2030; the tests reproduce all 112 official NOAA test values,
  declination within 0.005°). The page notes "magnetic north corrected"
  when it applies.
- While the compass runs, the whole dial rotates so the Kaaba marker
  points the precise direction; when the phone faces the Qibla the card
  says so, otherwise it says how far to turn left or right.
- Typed, friendly states: `requesting`, `denied` (allow the compass in the
  browser's site settings), `unavailable` (no readings arrive; keep the
  phone flat, away from metal), `unsupported` (no orientation sensor; use
  a separate compass app set to true north). The static dial stays as the
  fallback in every state.

`compass.js` owns the sensor lifecycle and `QiblaCard` stops it on unmount;
the tests assert that `stop()` removes every listener and that repeated
start/stop cycles do not stack listeners (leak sweep).

## Storage

localStorage only, two keys, nothing else:

- `islam-time:settings`: `{ version, method, madhab, theme }`. Version 2
  introduced "Automatic by country" as the default; a version 1 entry whose
  method was the old Kemenag default migrates to Automatic (which still
  resolves to Kemenag for Indonesia), while an explicitly chosen method is
  kept.
- `islam-time:place`: `{ version, place }`, where a place is a Kemenag
  region, a city anywhere in the world, or "My location" rounded to
  2 decimals

Entries are checked when read; anything unusable is deleted. If storage is
blocked, the app still works and opens on Kota Batam.

## Content-Security-Policy

`index.html` carries this policy as a meta tag:

```
default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self';
img-src 'self'; connect-src 'none'; manifest-src 'self'; worker-src 'self';
base-uri 'none'; form-action 'none'; require-trusted-types-for 'script';
trusted-types islam-time-sw
```

- `connect-src 'none'`: the page cannot fetch anything. Vite's module
  preload polyfill, which would use `fetch()`, is switched off. The city
  search stays offline by bundling its data instead of fetching it.
- No `'unsafe-inline'`: colours are written through the CSSOM
  (`style.setProperty`), which CSP does not block.
- Trusted Types are required for script URLs. The only policy allowed,
  `islam-time-sw`, approves exactly one URL, this build's `sw.js`, so the
  service worker can be registered.
- `frame-ancestors` cannot be set from a meta tag; a host that sends
  headers could add it.
- The dev server drops the tag (Vite's dev client needs inline scripts and
  styles); builds keep it. `npm run check:browser` counts violations.

## Service worker and installing

`public/sw.js` saves the app shell (HTML, JS, CSS, fonts, icons, the
worldwide city list) at install. `vite.config.js` writes this build's hashed
file list and a build id into it, so each deploy gets its own cache and the
old one is deleted. Pages are network first with the saved shell as the
offline fallback; hashed files are cache first. The worker never contacts
another origin. Because the times are calculated on the device, offline is
fully working, not a stale copy.

`public/manifest.webmanifest` makes the app installable (standalone, icons
192/512, maskable 512). `npm run icons` renders the PNG icons from
`public/favicon.svg`.