# Islam Time: prayer time calculation

Prayer times are calculated in the browser with [adhan](https://github.com/batoulapps/adhan-js)
(adhan-js 4.4.6, MIT). Nothing is sent anywhere and nothing is fetched: the
coordinates and the date go in, six times come out. There is no prayer-times
API, so the app works the same offline.

The default method is **Automatic by country**: the most common method for
the place's country, resolved on the device and always named on the page.
For Indonesia it resolves to the method that reproduces the official
schedules of Kementerian Agama Republik Indonesia (Kemenag RI). This page
lists the Kemenag parameters, where the official numbers come from, how
closely the app matches them, and how the automatic per-country defaults
are chosen.

## Official source

Kemenag publishes its schedules through **SIHAT** (Sistem Informasi Hisab
Rukyat), run by the Direktorat Jenderal Bimbingan Masyarakat Islam:
<https://sihat.kemenag.go.id/jadwal-salat>. The page states that the
schedules use "metode baku Kementerian Agama" (Kemenag's standard method)
and are calculated for the coordinates of each kabupaten/kota. The Bimas
Islam schedule page, <https://bimasislam.kemenag.go.id/jadwal-sholat>,
shows the same numbers ("angkanya sama dengan sihat.kemenag.go.id"); for
Kota Batam and Jakarta Pusat in 2027 all 5,840 published values
(8 per day, 365 days, 2 regions) are identical on both sites.

Neither site lists the numeric parameters, so they were determined from the
published times (below) and then checked against every day of 2027.

The official data used here was retrieved on 2027-01-01 with the same
requests the SIHAT page makes:

- `https://sihat.kemenag.go.id/api/wilayah?semua=1`: all 514 kabupaten/kota
  with the latitude, longitude and UTC offset Kemenag uses. Bundled as
  `src/data/regions.js` for the offline city search.
- `https://sihat.kemenag.go.id/api/jadwal?wilayah=<id>&bulan=<YYYY-MM>`: the
  monthly schedule. Saved as `tests/fixtures/kemenag-2027.json` for the tests.

`node scripts/fetch-kemenag.mjs regions` and
`node scripts/fetch-kemenag.mjs schedules <year>` download them again. The
app itself never calls SIHAT. SIHAT asks that Kemenag be named as the source
wherever its data is shown; the footer and README do that.

## Kemenag RI parameters

| Time | Rule in the app | How well the rule fits (Batam + Jakarta, 730 days) |
|---|---|---|
| Subuh (Fajr) | Sun 20° below the horizon, + 2 min, rounded up | 20.0°: 720 days exact; 19.9°: 427; 20.1°: 429 |
| Terbit (Sunrise) | Sun's centre 1° below the horizon, − 2 min, rounded down | −1°: 716 exact; adhan's usual −0.833°: 193 |
| Dzuhur | Solar transit + 3 min, rounded up | +3 min: 727 exact; +2 min: 8 (off by up to 2 min) |
| Ashar | Shafi'i shadow (object length + noon shadow), + 2 min, rounded up | Hanafi would be 52–74 min later than every official Ashar |
| Maghrib | Sun's centre 1° below the horizon, + 2 min, rounded up | −1°: 722 exact; −0.833°: 219 |
| Isya | Sun 18° below the horizon, + 2 min, rounded up | 18.0°: 720 exact; 17.9°: 413; 18.1°: 421 |

- **Ihtiyat** (precautionary margin): 2 minutes, added to Subuh, Ashar,
  Maghrib and Isya and taken off Terbit. Dzuhur is 3 minutes after transit.
- **Rounding**: up to the next whole minute, except Terbit, which is rounded
  down, so the end of Subuh time is never shown late.
- **Horizon**: −1° for Terbit and Maghrib covers refraction, the Sun's
  radius and the dip of the horizon in one number; no separate elevation
  correction is used. adhan's default is −0.833°, so the app asks adhan for
  the moment the Sun is 1° down: Maghrib with adhan's `maghribAngle`, and
  Terbit by solving the morning twilight equation for a 1° angle.
- **Coordinates**: Kemenag's own point for each kabupaten/kota, for example
  Kota Batam 1.12647, 104.05296 and Kota Administrasi Jakarta Pusat
  −6.17291, 106.81870. The default place uses Batam's.
- **Time zone**: the region's official zone (WIB UTC+7, WITA UTC+8, WIT
  UTC+9).
- Imsak (Subuh − 10 minutes) and Dhuha are published by Kemenag but not
  shown in the app.

The parameters live in `KEMENAG` in `src/services/prayerTimes.js`.

## How closely the app matches

| Comparison | Times compared | Identical | Off by 1 minute | Off by more |
|---|---|---|---|---|
| Kota Batam, every day of 2027 | 2,190 | 2,161 (98.7%) | 29 | 0 |
| Kota Adm. Jakarta Pusat, every day of 2027 | 2,190 | 2,146 (98.0%) | 44 | 0 |
| 10 more regions, June and December 2027 | 3,660 | 3,629 (99.2%) | 31 | 0 |
| **All** | **8,040** | **7,936 (98.7%)** | **104** | **0** |

The ten further regions cover all three time zones and the corners of the
country: Kota Banda Aceh, Kota Sabang, Kota Surabaya, Kota Pontianak (WIB),
Kota Denpasar, Kota Kupang, Kota Makassar (WITA), Kota Ambon, Kota
Jayapura and Kabupaten Merauke (WIT).

An exact match on every day is not possible with an independent solar
model, and the reason is visible in the numbers. Every difference is a
single minute at a rounding boundary: before rounding, the calculated time
is within 30 seconds of a whole minute in all 104 cases, within 3 seconds
in 94, and within 20 seconds in 102. adhan's solar position (Meeus'
algorithms) and Kemenag's ephemeris differ by a few seconds, which is
enough to round to the neighbouring minute when a time sits right on the
boundary.

The ten largest gaps (10 to 28 seconds) all fall on 21 and 22 March 2027.
On 22 March every official time for both cities is 10 to 16 seconds later
than adhan's, while the surrounding days agree within a few seconds; since
all five times move together on that one day, the shift is in the official
data rather than in one of the parameters.

The full list of differences is in the appendix.

### What the tests assert

`tests/prayerTimes.test.js` runs against the official fixture on every
`npm test`:

- every one of the six times on all 365 days of 2027 is within 1 minute of
  the official schedule, for Batam and for Jakarta Pusat;
- the same for the ten other regions in June and December;
- at least 98% of the Batam and Jakarta times are identical, and every
  difference is exactly one minute;
- four named days are identical to the minute: Batam on 1 January and
  21 June 2027, Jakarta Pusat on 1 March and 1 September 2027;
- the result is the same whether the device is set to UTC, Asia/Jakarta,
  America/Los_Angeles, Pacific/Kiritimati or Europe/London.

## Other methods

Settings offers adhan's methods as adhan defines them:

| Method | Fajr | Isha |
|---|---|---|
| Muslim World League | 18° | 17° |
| ISNA (North America) | 15° | 15° |
| Egyptian General Authority of Survey | 19.5° | 17.5° |
| Umm al-Qura, Makkah | 18.5° | 90 min after Maghrib |
| University of Islamic Sciences, Karachi | 18° | 18° |
| Dubai | 18.2° | 18.2° |
| Kuwait | 18° | 17.5° |
| Qatar | 18° | 90 min after Maghrib |
| MUIS (Singapore) | 20° | 18° |
| Diyanet (Türkiye) | 18° | 17° |
| Institute of Geophysics, Tehran | 17.7° | 14° |
| Moonsighting Committee Worldwide | 18° | 18°, seasonal |

These keep adhan's own minute adjustments and rounding (nearest minute;
MUIS rounds up). For every method, including Kemenag's, the app uses
adhan's recommended high-latitude rule (middle of the night up to 48°,
seventh of the night above) and, inside the polar circles, borrows times
from the nearest latitude where the Sun still rises and sets (adhan's
`AqrabBalad`). Those polar times are approximations; there the fixed
minute offsets can even put Terbit before Subuh. The countdown always has a
next time to show (tested for Tromsø in June).

## Automatic by country

The default setting resolves to the common method of the place's country
and always names the method it picked (the times card, the settings detail
and the screen-reader announcements say "Automatic by country (now:
…)", and switching places says when the picked method changes). The choice
follows two documented sources:

1. **PrayTimes.org's "Calculation Methods" region table**
   (<https://praytimes.org/docs/methods>), the widely used reference
   recommendation: Muslim World League for Europe, the Far East and parts
   of the US; ISNA for North America; the Egyptian General Authority of
   Survey for Africa, Syria and Lebanon; Umm al-Qura for the Arabian
   Peninsula; Karachi for Pakistan, Afghanistan, Bangladesh and India;
   Tehran for Iran.
2. **adhan's method notes** (<https://github.com/batoulapps/adhan-js>,
   `METHODS.md`), which document a national method for several countries
   and recommend the Moonsighting Committee where neither region fits
   well, i.e. "recommended for North America and the UK".

Where adhan ships an official national method for a country on the region
list, it wins; where the region table names a method for a group, the
group's countries use it.

| Country (ISO 3166-1 alpha-2) | Automatic method | Source |
|---|---|---|
| Indonesia (ID) | **Kemenag RI** | this project; official schedules above |
| Singapore (SG), Malaysia (MY) | MUIS (Singapore) | adhan: used in Singapore and Malaysia |
| Türkiye (TR) | Diyanet | adhan: Diyanet |
| United Arab Emirates (AE) | Dubai | adhan: used in the UAE |
| Qatar (QA) | Qatar | adhan |
| Kuwait (KW) | Kuwait | adhan |
| United Kingdom (GB) | Moonsighting Committee | adhan: recommended for the UK |
| United States (US), Canada (CA) | ISNA | PrayTimes region table (adhan prefers Moonsighting there as well) |
| Iran (IR) | Tehran | PrayTimes region table |
| Pakistan (PK), Afghanistan (AF), Bangladesh (BD), India (IN) | Karachi | PrayTimes region table |
| Egypt (EG) | Egyptian General Authority | PrayTimes region table |
| Syria (SY), Lebanon (LB) | Egyptian General Authority | PrayTimes region table |
| Saudi Arabia (SA) | Umm al-Qura, Makkah | PrayTimes region table |
| everywhere else | Muslim World League | PrayTimes region table (Europe, Far East, default) |

The country itself comes from the place: the Kemenag regions and world
cities carry their ISO code, and "My location" resolves through the
bundled 1°×1° nearest-country grid (`src/services/countryLookup.js`), so
the automatic method works offline there too; near borders the grid can
report the neighbouring country when its big cities are nearest, and the
neighbouring methods usually agree. Any method stays available in
Settings and overrides Automatic.

## Asr madhab

"Standard" is the Shafi'i, Maliki and Hanbali rule (shadow equal to the
object's length plus its noon shadow), which Kemenag uses. "Hanafi" uses
twice the length. Choosing Hanafi with the Kemenag method keeps Kemenag's
ihtiyat and rounding, but the official schedules are Shafi'i only, so those
Asr times are not official.

## Time zones

A region's times are shown in its official zone. "My location" uses the
device's zone, since the device is at that place. The calculation does not
depend on the device's zone: adhan receives the place's calendar date, and
the results are formatted in the place's zone.

## Hijri date

With the Kemenag method (the one Automatic by country picks for Indonesia)
the Hijri date follows Kalender Hijriah Indonesia
as SIHAT publishes it (<https://sihat.kemenag.go.id/kalender-hijriah>),
stored in `src/data/hijri-kemenag.js` for 1445–1500 H (19 July 2023 to
16 November 2077):

- Month starts up to and including Syawal 1448 H are the official dates
  shown on SIHAT. 1 January 2027 is 23 Rajab 1448 H there and in the app.
- Later months are Kemenag's own calculation with the MABIMS criteria, as
  SIHAT labels them. The sidang isbat still decides the start of Ramadan,
  Syawal and Zulhijah each year, so those can move by a day.
- Outside that table, and with any other calculation method, the app uses
  the Umm al-Qura calendar built into the browser (`Intl`,
  `islamic-umalqura`). The two differ often: 8 of the 22 official month
  starts in 1447–1448 H are a day later than Umm al-Qura, Ramadan 1447
  among them (19 February 2026 in Indonesia, 18 February in Umm al-Qura).
- The date is matched to the civil day, as printed calendars show it; the
  Islamic day itself begins at Maghrib.

## Qibla

The bearing is adhan's `Qibla()`: the initial great-circle bearing to the
Kaaba (21.4225241, 39.8261818) in degrees clockwise from true north. SIHAT's
Arah Kiblat page uses the same formula with 21.422487, 39.826206; for Batam
and Jakarta the two agree to better than 0.0001°.

| Place | Qibla from true north | Distance to the Kaaba |
|---|---|---|
| Kota Batam | 293.08° (293° 04′ 46″) | 7,303 km |
| Kota Adm. Jakarta Pusat | 295.15° (295° 08′ 51″) | 7,916 km |

`tests/qibla.test.js` checks both against SIHAT's formula and against the
well-known bearings of New York (58.5°) and London (119.0°). The dial and
the live compass are described in `docs/architecture.md`.

## Magnetic declination: the compass's correction

The live compass turns a phone's magnetic heading into a true-north
heading with the **World Magnetic Model 2025** (WMM2025), the joint model
of NOAA's National Centers for Environmental Information and the British
Geological Survey, valid 2025–2030. The implementation
(`src/services/magneticDeclination.js`) is a direct port of NOAA's
spherical-harmonic synthesis to degree 12 with the official coefficient
file (header "2025.0 WMM-2025 11/13/2024"); dates outside the model's
window are clamped to it, as the official software does with a warning.

The tests keep the official files byte-for-byte in
`tests/fixtures/wmm2025/` and reproduce **all 112 official test values**
NOAA publishes with the model — 100 points printed to six decimals plus
the 12 published rounded points — with declination within 0.005° and the
other components within the print precision. The app computes declination
at sea level, the same as a phone in a hand; the 100-point set covers
altitudes from 0 to 600 km, so any phones' heights are inside the
validated envelope. At the places the app opens on (Batam, Jakarta Pusat)
the 2027 declination is a few tenths of a degree east of north, which is
exactly the correction applied to non-absolute sensor readings.

## Appendix: every one-minute difference

Official SIHAT time against the app's Kemenag RI calculation. "+1 min" means
the app shows the time a minute later than the official schedule.

| Region | Date | Time | Official | Calculated | Difference |
|---|---|---|---|---|---|
| Kota Batam | 2027-01-05 | Ashar | 15:36 | 15:37 | +1 min |
| Kota Batam | 2027-01-15 | Dzuhur | 12:17 | 12:16 | −1 min |
| Kota Batam | 2027-01-16 | Maghrib | 18:19 | 18:18 | −1 min |
| Kota Batam | 2027-01-19 | Maghrib | 18:20 | 18:19 | −1 min |
| Kota Batam | 2027-01-24 | Terbit | 06:10 | 06:11 | +1 min |
| Kota Batam | 2027-01-26 | Subuh | 04:56 | 04:55 | −1 min |
| Kota Batam | 2027-01-29 | Terbit | 06:11 | 06:12 | +1 min |
| Kota Batam | 2027-02-07 | Subuh | 04:59 | 04:58 | −1 min |
| Kota Batam | 2027-02-12 | Isya | 19:34 | 19:33 | −1 min |
| Kota Batam | 2027-02-13 | Maghrib | 18:24 | 18:23 | −1 min |
| Kota Batam | 2027-03-22 | Subuh | 04:54 | 04:53 | −1 min |
| Kota Batam | 2027-03-22 | Terbit | 06:05 | 06:04 | −1 min |
| Kota Batam | 2027-03-22 | Dzuhur | 12:15 | 12:14 | −1 min |
| Kota Batam | 2027-03-22 | Maghrib | 18:18 | 18:17 | −1 min |
| Kota Batam | 2027-03-22 | Isya | 19:26 | 19:25 | −1 min |
| Kota Batam | 2027-03-25 | Isya | 19:25 | 19:24 | −1 min |
| Kota Batam | 2027-04-07 | Subuh | 04:48 | 04:47 | −1 min |
| Kota Batam | 2027-04-26 | Ashar | 15:23 | 15:22 | −1 min |
| Kota Batam | 2027-05-02 | Ashar | 15:24 | 15:23 | −1 min |
| Kota Batam | 2027-05-23 | Subuh | 04:36 | 04:35 | −1 min |
| Kota Batam | 2027-06-11 | Isya | 19:27 | 19:26 | −1 min |
| Kota Batam | 2027-06-25 | Terbit | 05:57 | 05:58 | +1 min |
| Kota Batam | 2027-08-22 | Subuh | 04:46 | 04:47 | +1 min |
| Kota Batam | 2027-09-11 | Subuh | 04:43 | 04:42 | −1 min |
| Kota Batam | 2027-09-17 | Ashar | 15:04 | 15:03 | −1 min |
| Kota Batam | 2027-10-12 | Terbit | 05:44 | 05:45 | +1 min |
| Kota Batam | 2027-11-03 | Ashar | 15:11 | 15:10 | −1 min |
| Kota Batam | 2027-12-01 | Terbit | 05:47 | 05:48 | +1 min |
| Kota Batam | 2027-12-29 | Terbit | 06:00 | 06:01 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-01-10 | Ashar | 15:28 | 15:29 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-01-12 | Subuh | 04:26 | 04:25 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-01-25 | Terbit | 05:49 | 05:50 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-02-15 | Isya | 19:30 | 19:29 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-02-18 | Isya | 19:29 | 19:28 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-09 | Ashar | 15:10 | 15:09 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-21 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-21 | Maghrib | 18:07 | 18:06 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-22 | Terbit | 05:54 | 05:53 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-22 | Dzuhur | 12:04 | 12:03 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-22 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-22 | Isya | 19:15 | 19:14 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-24 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-25 | Maghrib | 18:05 | 18:04 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-03-28 | Isya | 19:12 | 19:11 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-04-06 | Ashar | 15:15 | 15:14 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-04-07 | Ashar | 15:15 | 15:14 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-04-07 | Maghrib | 17:59 | 17:58 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-04-08 | Ashar | 15:15 | 15:14 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-04-09 | Ashar | 15:15 | 15:14 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-04-10 | Ashar | 15:15 | 15:14 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-06 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-07 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-08 | Subuh | 04:36 | 04:35 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-08 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-09 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-10 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-10 | Isya | 19:00 | 18:59 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-11 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-12 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-05-13 | Ashar | 15:14 | 15:13 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-06-04 | Ashar | 15:16 | 15:15 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-07-03 | Ashar | 15:21 | 15:22 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-07-12 | Terbit | 06:01 | 06:02 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-07-13 | Subuh | 04:45 | 04:44 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-07-30 | Isya | 19:10 | 19:09 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-08-04 | Ashar | 15:23 | 15:24 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-08-20 | Ashar | 15:19 | 15:20 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-09-18 | Terbit | 05:41 | 05:42 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-09-18 | Ashar | 15:03 | 15:02 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-10-02 | Ashar | 14:51 | 14:50 | −1 min |
| Kota Adm. Jakarta Pusat | 2027-10-27 | Terbit | 05:24 | 05:25 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-11-07 | Terbit | 05:22 | 05:23 | +1 min |
| Kota Adm. Jakarta Pusat | 2027-11-26 | Terbit | 05:23 | 05:24 | +1 min |
| Kabupaten Merauke | 2027-12-20 | Ashar | 15:05 | 15:06 | +1 min |
| Kabupaten Merauke | 2027-12-24 | Ashar | 15:07 | 15:08 | +1 min |
| Kota Ambon | 2027-06-27 | Ashar | 15:56 | 15:57 | +1 min |
| Kota Ambon | 2027-12-01 | Subuh | 04:46 | 04:45 | −1 min |
| Kota Ambon | 2027-12-17 | Ashar | 15:52 | 15:53 | +1 min |
| Kota Ambon | 2027-12-29 | Dzuhur | 12:33 | 12:32 | −1 min |
| Kota Banda Aceh | 2027-06-10 | Maghrib | 18:55 | 18:54 | −1 min |
| Kota Banda Aceh | 2027-06-24 | Terbit | 06:24 | 06:25 | +1 min |
| Kota Banda Aceh | 2027-12-19 | Ashar | 16:00 | 16:01 | +1 min |
| Kota Banda Aceh | 2027-12-21 | Ashar | 16:01 | 16:02 | +1 min |
| Kota Banda Aceh | 2027-12-28 | Dzuhur | 12:44 | 12:43 | −1 min |
| Kota Denpasar | 2027-12-06 | Ashar | 15:38 | 15:39 | +1 min |
| Kota Denpasar | 2027-12-13 | Ashar | 15:42 | 15:43 | +1 min |
| Kota Jayapura | 2027-06-29 | Ashar | 15:07 | 15:08 | +1 min |
| Kota Jayapura | 2027-12-01 | Subuh | 03:58 | 03:57 | −1 min |
| Kota Jayapura | 2027-12-14 | Isya | 18:57 | 18:58 | +1 min |
| Kota Kupang | 2027-12-04 | Subuh | 03:52 | 03:51 | −1 min |
| Kota Kupang | 2027-12-12 | Subuh | 03:54 | 03:53 | −1 min |
| Kota Makassar | 2027-06-08 | Subuh | 04:46 | 04:45 | −1 min |
| Kota Makassar | 2027-12-04 | Subuh | 04:19 | 04:18 | −1 min |
| Kota Makassar | 2027-12-10 | Maghrib | 18:11 | 18:10 | −1 min |
| Kota Makassar | 2027-12-16 | Maghrib | 18:14 | 18:13 | −1 min |
| Kota Pontianak | 2027-06-07 | Terbit | 05:34 | 05:35 | +1 min |
| Kota Pontianak | 2027-06-24 | Dzuhur | 11:48 | 11:49 | +1 min |
| Kota Pontianak | 2027-12-29 | Terbit | 05:37 | 05:38 | +1 min |
| Kota Sabang | 2027-12-12 | Subuh | 05:18 | 05:17 | −1 min |
| Kota Sabang | 2027-12-21 | Isya | 19:47 | 19:48 | +1 min |
| Kota Sabang | 2027-12-23 | Isya | 19:48 | 19:49 | +1 min |
| Kota Surabaya | 2027-06-11 | Subuh | 04:17 | 04:16 | −1 min |
| Kota Surabaya | 2027-06-26 | Ashar | 14:55 | 14:56 | +1 min |
| Kota Surabaya | 2027-12-06 | Isya | 18:54 | 18:55 | +1 min |
