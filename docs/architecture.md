# Islam Time: architecture

A static Vite + React app in plain JavaScript, styled with Tailwind CSS 4.
There is no backend, no API, no build-time secret, and the page makes no
network request of its own: prayer times, the Qibla, the Hijri date and the
city search all run on the device.

## Component tree

```
App
├── SkyScene                the hero: sky gradient, stars, crescent, sun, glow, Mosque
│   ├── CountdownRing       next prayer, Arabic name, live countdown, ring
│   └── (place and dates)   place, zone, Gregorian and Hijri date
├── Card "Prayer times"     PrayerList: six times, next one highlighted
├── QiblaCard               fixed bearing dial, degrees, how to turn, distance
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
   `services/prayerTimes.js` (see `docs/calculation.md`).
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
| `prayerTimes.js` | adhan wrapper; Kemenag RI method and the other methods |
| `schedule.js` | next/previous time, countdown text, ring progress |
| `sky.js` | the six sky phases and their boundaries |
| `themes.js` | one palette per phase; `applyTheme` |
| `hijri.js` | Kalender Hijriah Indonesia table, Umm al-Qura fallback |
| `qibla.js` | bearing (adhan), distance, compass words |
| `geolocation.js` | "Use my location": rounded position, typed errors |
| `places.js` | default place (Kota Batam), validation, labels |
| `regionSearch.js` | offline search over the 514 kabupaten/kota |
| `storage.js` | settings and place in localStorage, versioned and checked |
| `time.js` | calendar dates and clocks at a place's time zone |

`regionSearch.js` and its data (`data/regions.js`, 10.6 kB gzipped) are a
separate file that loads when the search box is first used. The service
worker saves it with everything else, so search works offline.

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
  recalculated. Location failures use `role="alert"`. The countdown is a
  `role="timer"`, which screen readers do not read out every second.
- Arabic names are marked `lang="ar" dir="rtl"`; they repeat the English
  names, so they are hidden from screen readers.
- Works from 320 px wide; the browser check fails on horizontal scrolling.

## Qibla: why a fixed dial

The Qibla card shows a fixed dial with north at the top, the bearing in
degrees, the compass direction, how far to turn from true north and the
distance to the Kaaba. It does not rotate with the phone.

A live compass was left out on purpose:

- **Permission model**: it differs by browser. Safari on iOS needs
  `DeviceOrientationEvent.requestPermission()` behind a prompt; Chrome on
  Android gives `deviceorientationabsolute` to any page without asking;
  Firefox offers no absolute heading at all. One app would behave three
  ways, one of them silently reading a sensor.
- **Accuracy**: these events report magnetic north, not true north, so a
  correct arrow needs a magnetic declination model, and phone compasses
  need calibration and are thrown off by nearby metal. A wrong arrow that
  looks precise is worse than a number.
- **Reach**: a fixed dial works the same on desktops, tablets and phones,
  offline, with no prompt.

To face the Qibla, find true north with any compass set to true north (or a
known landmark) and turn by the angle shown.

## Storage

localStorage only, two keys, nothing else:

- `islam-time:settings`: `{ version, method, madhab, theme }`
- `islam-time:place`: `{ version, place }`, where a place is a region (with
  Kemenag's coordinates) or "My location" rounded to 2 decimals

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
  preload polyfill, which would use `fetch()`, is switched off.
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

`public/sw.js` saves the app shell (HTML, JS, CSS, fonts, icons, the city
list) at install. `vite.config.js` writes this build's hashed file list and
a build id into it, so each deploy gets its own cache and the old one is
deleted. Pages are network first with the saved shell as the offline
fallback; hashed files are cache first. The worker never contacts another
origin. Because the times are calculated on the device, offline is fully
working, not a stale copy.

`public/manifest.webmanifest` makes the app installable (standalone, icons
192/512, maskable 512). `npm run icons` renders the PNG icons from
`public/favicon.svg`.
