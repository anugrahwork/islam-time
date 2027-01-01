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

Correctness comes first. The default method reproduces Kemenag RI's
official schedules: every time of every day of 2027 for Batam and Jakarta is
within a minute of the official schedule, and 98% are identical
(`docs/calculation.md`). Other common methods and the Hanafi Asr are in
Settings. All calculation happens on the device, so it works offline and
never sends a location anywhere.

## Location

- **Use my location**: asks the browser for the position only when tapped,
  rounds it to 2 decimals (about 1 km), remembers it on the device and
  recalculates. If the position can't be used (blocked, unavailable, too
  slow, not supported), the times on screen stay and a message says what
  happened and what to try.
- **City search**: all 514 kabupaten/kota of Indonesia, with Kemenag's own
  coordinates and time zones, searched on the device as you type. Nothing
  typed leaves the device.
- The last choice is remembered on the device.

## Qibla

The bearing from the current place in degrees from true north, on a fixed
dial, with how far to turn from north and the distance to the Kaaba. No
compass sensor and no permission (see `docs/architecture.md`).

## Settings

Calculation method (Kemenag RI by default), Asr madhab (standard or
Hanafi) and theme (follow the sky, or one fixed sky). Saved on the device
only.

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
  prayer and for location changes, usable from 320 px wide.
- Installable, works offline, a tight Content-Security-Policy with zero
  violations, self-hosted fonts.
