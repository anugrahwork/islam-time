# Islam Time

**Prayer times and Qibla in a sky that changes with the prayers.**

No ads. No account. No tracking. No backend, no API key, free forever.

Not published yet. When GitHub Pages is switched on, the site will be at
`https://anugrahwork.github.io/islam-time/`.

| Pre-dawn | Midday | Sunset | Night |
|---|---|---|---|
| ![Pre-dawn sky before Fajr](docs/screenshots/dawn-mobile.png) | ![Bright midday sky](docs/screenshots/day-mobile.png) | ![Sunset sky before Maghrib](docs/screenshots/sunset-mobile.png) | ![Night sky with crescent after Isha](docs/screenshots/night-mobile.png) |

Desktop: [pre-dawn](docs/screenshots/dawn-desktop.png),
[midday](docs/screenshots/day-desktop.png),
[sunset](docs/screenshots/sunset-desktop.png),
[night](docs/screenshots/night-desktop.png).

## Features

- Fajr, Sunrise, Dhuhr, Asr, Maghrib and Isha with Arabic names, the Hijri
  date, and the next prayer highlighted with a live countdown ring
- **Kemenag RI by default**, matching the official Kementerian Agama
  schedules: within 1 minute on every day of 2027 for Batam and Jakarta,
  and identical 98% of the time ([how](docs/calculation.md))
- Other common methods (Muslim World League, ISNA, Egypt, Umm al-Qura,
  Karachi, Dubai, Kuwait, Qatar, MUIS, Diyanet, Tehran, Moonsighting
  Committee) and the Hanafi Asr
- Opens instantly on Kota Batam; no permission prompt until you ask
- **Use my location**: asked only when tapped, rounded to about 1 km, kept
  on the device
- Offline search over all 514 kabupaten/kota of Indonesia, with Kemenag's
  own coordinates
- Qibla bearing on a fixed dial, with how far to turn from true north and
  the distance to the Kaaba
- One layout whose sky follows the prayer phases at your place: pre-dawn,
  sunrise, midday, afternoon, sunset and night, with a mosque on the
  horizon; or pick a sky by hand
- Installable, works fully offline, WCAG 2.2 AA contrast in every theme,
  keyboard and screen-reader friendly, from 320 px wide

## Privacy

Everything is calculated in your browser with
[adhan](https://github.com/batoulapps/adhan-js). The page cannot connect
to any server (`connect-src 'none'` in its Content-Security-Policy), so
nothing you do leaves the device:

- **Your location** is asked for only when you tap **Use my location**. It
  is rounded to 2 decimal places and used on the device to calculate the
  times and the Qibla. No reverse geocoding, no IP lookup.
- **City search** runs over a list built into the app.
- **Saved on this device**: your settings (method, Asr, theme) and the last
  place you chose, in localStorage. Clearing this site's data removes them.
- Fonts are self-hosted. No analytics, no trackers, no cookies.

## Install (Add to Home Screen)

Open the site in a phone or desktop browser and use "Add to Home Screen" or
"Install app". It opens like an app and works offline, including the times,
the Qibla and the city search.

## Tech stack

- **Vite** and **React**, plain JavaScript
- **Tailwind CSS 4**, configured in `src/styles/index.css`
- **adhan** for prayer times and the Qibla bearing
- **Plus Jakarta Sans** and **Reem Kufi**, self-hosted from `@fontsource`
- A hand-written service worker (`public/sw.js`) for the offline shell
- **Vitest**, Testing Library and jsdom for tests; Playwright and axe-core
  for the browser checks

## Getting started

Use Node 22 (`.nvmrc`).

```bash
npm ci
npm run dev        # local dev server
npm test           # unit and component tests
npm run build      # production build in dist/
npm run preview    # serve the build at http://localhost:4173/islam-time/
```

Browser checks (every theme at 1280 px and 320 px, CSP violations, axe-core,
focus outlines, reduced motion, location allowed and denied, offline
reopen). They also refresh `docs/screenshots/`:

```bash
npx playwright install chromium   # once, or set CHROMIUM_PATH
npm run build && npm run check:browser
```

Other scripts:

- `npm run icons`: render the PWA icons from `public/favicon.svg`
- `node scripts/fetch-kemenag.mjs regions`: refresh the region list
- `node scripts/fetch-kemenag.mjs schedules 2027`: refresh the official
  schedules the tests compare against

## Project structure

```
islam-time/
├── .github/
│   ├── dependabot.yml
│   └── workflows/
│       └── deploy.yml
├── docs/
│   ├── architecture.md      components, sky phases, CSP, Qibla dial choice
│   ├── calculation.md       Kemenag parameters, sources, verification
│   ├── product.md
│   └── screenshots/
├── public/
│   ├── favicon.svg
│   ├── fonts/               OFL license texts
│   ├── icons/
│   ├── manifest.webmanifest
│   └── sw.js
├── scripts/
│   ├── browser-check.mjs
│   ├── fetch-kemenag.mjs
│   └── render-icons.mjs
├── src/
│   ├── components/          SkyScene, Mosque, CountdownRing, PrayerList, …
│   ├── data/                regions.js, hijri-kemenag.js
│   ├── hooks/useNow.js
│   ├── services/            prayerTimes, schedule, sky, themes, hijri, qibla, …
│   ├── styles/
│   ├── App.jsx
│   └── main.jsx
├── tests/                   Vitest suites and the official Kemenag fixture
├── index.html
├── package.json
└── vite.config.js
```

## Deploying to GitHub Pages

The site is built for `https://anugrahwork.github.io/islam-time/` (`base` in
`vite.config.js`, `start_url` and `scope` in the manifest).
`.github/workflows/deploy.yml` runs on every push to `main` (or by hand):
it installs with `npm ci`, runs the tests, builds and deploys `dist/`. Its
actions are pinned to full commit SHAs and each job gets only the
permissions it needs (`contents: read` to build; `pages: write` and
`id-token: write` to deploy). It needs Settings > Pages > Source = "GitHub
Actions". GitHub serves Pages from a private repository only on paid plans.

## Sources and licenses

- Kemenag RI schedules, regions and Kalender Hijriah Indonesia: **SIHAT,
  Kementerian Agama Republik Indonesia** (<https://sihat.kemenag.go.id>).
  The app bundles the region list and Hijri month table; the official
  schedules are used only as test fixtures.
- [adhan](https://github.com/batoulapps/adhan-js) by Batoul Apps, MIT.
- Plus Jakarta Sans (The Plus Jakarta Sans Project Authors, Tokotype) and
  Reem Kufi (The Reem Kufi Project Authors, Aliftype), SIL Open Font
  License 1.1; license texts in [`public/fonts/`](public/fonts/).

Islam Time is released under the MIT License; see [LICENSE](LICENSE).
