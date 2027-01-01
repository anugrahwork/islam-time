# Islam Time: product

Islam Time shows today's prayer times and the Qibla direction in one screen
whose sky changes with the prayers. It is free forever, with no ads, no
account, no tracking, no backend and no API key. The footer says it plainly:
"No ads. No account. No tracking."

## First screen

- Opens instantly on Kota Batam, Indonesia, with the coordinates Kemenag
  uses for it. No lookup, no network, no permission prompt.
- Shows Fajr, Sunrise, Dhuhr, Asr, Maghrib and Isha for the place's own
  date and time zone, with their Arabic names.
- The next prayer is highlighted in the list and shown in the countdown
  ring with a live countdown. Between Fajr and Sunrise the ring counts down
  to Sunrise, the end of Fajr time. After Isha it counts down to tomorrow's
  Fajr.
- The Gregorian and Hijri dates sit under the ring.

## Correct times

Correctness comes first. The default is **Automatic by country**: the app
picks the method most used in the place's country and always says which
one. For Indonesia that is Kemenag RI, which reproduces the official
schedules: every time of every day of 2027 for Batam and Jakarta is within
a minute of the official schedule, and 98% are identical
(`docs/calculation.md`). The per-country defaults follow PrayTimes.org's
region table and adhan's method notes; every method and the Hanafi Asr
remain one tap away in Settings. All calculation happens on the device, so
it works offline and never sends a location anywhere.

## Location

- **Use my location**: asks the browser for the position only when tapped,
  rounds it to 2 decimals (about 1 km), remembers it on the device and
  recalculates. If the position can't be used (blocked, unavailable, too
  slow, not supported), the times on screen stay and a message says what
  happened and what to try. Its country — found from the bundled grid — also
  feeds Automatic by country, so the method works offline for My location
  too.
- **City search**: the world's cities (about 12,200 places in 243
  countries: capitals, regional capitals and cities from 50,000 people in
  the GeoNames cities15000 dataset, with alternate spellings and each
  place's time zone) plus all 514 kabupaten/kota of Indonesia, with
  Kemenag's own coordinates and time zones, all searched on the device as
  you type. Nothing typed leaves the device, and the list comes with the
  app, so it works offline.
- The last choice is remembered on the device.

## Qibla

The bearing from the current place in degrees from true north, a static
dial as the fallback, how far to turn and the distance to the Kaaba. Tapping
**Use phone compass** starts a live compass: the dial rotates with the
phone and the Kaaba marker points the way. Permission (iOS) is asked only
then, never on page load; Android's absolute orientation is used when the
phone has it, and magnetic headings are corrected to true north with the
official WMM2025 model (validated against all 112 official NOAA test
values). Denied, unavailable and unsupported devices get a friendly,
specific message and keep the static dial.

## Settings

Calculation method (Automatic by country by default), Asr madhab (standard
or Hanafi) and theme (follow the sky, or one fixed sky). Saved on the
device only.

## The sky

One layout whose look follows the prayer phases at the place: pre-dawn
indigo and pink before Fajr, a warm glow at sunrise, a bright midday sky, a
warm late afternoon at Asr, orange and purple before Maghrib, and a midnight
navy sky with a crescent and stars after Isha. A mosque stands on the
horizon; its windows glow gold after dark, and dark skies carry gold
accents. Changes between phases are smooth unless the device asks for
reduced motion.

## Quality bar

- WCAG 2.2 AA contrast in every theme, keyboard access to every control
  with a visible focus outline, screen-reader announcements for the next
  prayer, location changes and compass states, usable from 320 px wide.
- Installable, works offline, a tight Content-Security-Policy with zero
  violations, self-hosted fonts.