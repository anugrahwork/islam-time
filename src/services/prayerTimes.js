// src/services/prayerTimes.js
//
// Prayer times, calculated on the device with the adhan library. Nothing is
// sent anywhere: the coordinates and the date go in, six instants come out.
//
// The default method reproduces the official schedules of Kementerian Agama
// RI (Kemenag). docs/calculation.md lists the parameters, where they come
// from, and how closely they match the published schedules.

import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PolarCircleResolution,
  PrayerTimes,
  Rounding,
} from 'adhan';
import { countryFromCoordinates } from './countryLookup';

const MINUTE_MS = 60 * 1000;

export const PRAYERS = Object.freeze([
  { id: 'fajr', name: 'Fajr', arabic: 'الفجر' },
  { id: 'sunrise', name: 'Sunrise', arabic: 'الشروق' },
  { id: 'dhuhr', name: 'Dhuhr', arabic: 'الظهر' },
  { id: 'asr', name: 'Asr', arabic: 'العصر' },
  { id: 'maghrib', name: 'Maghrib', arabic: 'المغرب' },
  { id: 'isha', name: 'Isha', arabic: 'العشاء' },
]);

export const PRAYER_IDS = Object.freeze(PRAYERS.map((p) => p.id));

// Kemenag RI, as published by SIHAT (sihat.kemenag.go.id) for every
// kabupaten/kota. Fitted and checked against the official 2027 schedules.
export const KEMENAG = Object.freeze({
  fajrAngle: 20, // Subuh: Sun 20° below the horizon
  ishaAngle: 18, // Isya: Sun 18° below the horizon
  horizonAltitude: -1, // Terbit and Maghrib: Sun's centre 1° below the horizon
  ihtiyat: 2, // minutes added to Subuh, Ashar, Maghrib and Isya, taken off Terbit
  dhuhrAfterTransit: 3, // Dzuhur: minutes after the Sun crosses the meridian
  // Asr: shadow = object length + noon shadow (Shafi'i), unless changed.
  // Rounding: up to the next whole minute, except Terbit, which rounds down.
});

export const DEFAULT_METHOD = 'auto';
export const DEFAULT_MADHAB = 'shafi';

// Countries pick their own common method, so the app's default is
// "Automatic by country": it resolves to the method most used in the
// place's country and always says which one it picked. The table follows
// PrayTimes.org's "Calculation Methods" region table
// (https://praytimes.org/docs/methods) — MWL for Europe, the Far East and
// parts of the US; ISNA for North America; the Egyptian method for Africa,
// Syria and Lebanon; Umm al-Qura for the Arabian Peninsula; Karachi for
// Pakistan, Afghanistan, Bangladesh and India; Tehran for Iran — adjusted
// where adhan ships an official national method for that country
// (https://github.com/batoulapps/adhan-js METHODS.md): Dubai for the UAE,
// Qatar, Kuwait, Diyanet for Türkiye, MUIS for Singapore and Malaysia, and
// the Moonsighting Committee for the UK, which adhan recommends there
// along with North America. Indonesia is Kemenag RI, the official method
// (docs/calculation.md); every other country falls back to MWL.
const COUNTRY_METHODS = Object.freeze({
  // adhan's national methods, used where their notes and the PrayTimes
  // region table agree.
  ID: 'kemenag',
  SG: 'singapore',
  MY: 'singapore',
  TR: 'turkey',
  AE: 'dubai',
  QA: 'qatar',
  KW: 'kuwait',
  GB: 'moonsighting',
  IR: 'tehran',
  // PrayTimes.org region table.
  US: 'isna',
  CA: 'isna',
  PK: 'karachi',
  AF: 'karachi',
  BD: 'karachi',
  IN: 'karachi',
  EG: 'egypt',
  SY: 'egypt',
  LB: 'egypt',
  SA: 'makkah',
});

// The concrete method behind "Automatic by country": the per-country table,
// through the place's ISO code when it has one (a world city or a Kemenag
// region), through the nearest-country grid for "My location", or the
// Muslim World League when nothing is known.
export function resolveMethodId(method, place = {}) {
  if (isMethod(method) && method !== 'auto') return method;
  const { countryCode } = place;
  if (typeof countryCode === 'string' && countryCode) return COUNTRY_METHODS[countryCode] ?? 'mwl';
  const { latitude, longitude } = place;
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    const code = countryFromCoordinates(latitude, longitude);
    if (code) return COUNTRY_METHODS[code] ?? 'mwl';
  }
  return 'mwl';
}

export function isMadhab(id) {
  return id === 'shafi' || id === 'hanafi';
}

// Calculation methods offered in Settings. `create` returns fresh adhan
// parameters; Kemenag and Automatic are built/resolved separately.
export const METHODS = Object.freeze([
  { id: 'auto', label: 'Automatic by country', detail: 'Picks the method most used in the country of the place' },
  { id: 'kemenag', label: 'Kemenag RI (Indonesia)', detail: 'Fajr 20°, Isha 18°, 2-minute ihtiyat' },
  { id: 'mwl', label: 'Muslim World League', detail: 'Fajr 18°, Isha 17°', create: () => CalculationMethod.MuslimWorldLeague() },
  { id: 'isna', label: 'ISNA (North America)', detail: 'Fajr 15°, Isha 15°', create: () => CalculationMethod.NorthAmerica() },
  { id: 'egypt', label: 'Egyptian General Authority of Survey', detail: 'Fajr 19.5°, Isha 17.5°', create: () => CalculationMethod.Egyptian() },
  { id: 'makkah', label: 'Umm al-Qura, Makkah', detail: 'Fajr 18.5°, Isha 90 min after Maghrib', create: () => CalculationMethod.UmmAlQura() },
  { id: 'karachi', label: 'University of Islamic Sciences, Karachi', detail: 'Fajr 18°, Isha 18°', create: () => CalculationMethod.Karachi() },
  { id: 'dubai', label: 'Dubai', detail: 'Fajr 18.2°, Isha 18.2°', create: () => CalculationMethod.Dubai() },
  { id: 'kuwait', label: 'Kuwait', detail: 'Fajr 18°, Isha 17.5°', create: () => CalculationMethod.Kuwait() },
  { id: 'qatar', label: 'Qatar', detail: 'Fajr 18°, Isha 90 min after Maghrib', create: () => CalculationMethod.Qatar() },
  { id: 'singapore', label: 'MUIS (Singapore)', detail: 'Fajr 20°, Isha 18°', create: () => CalculationMethod.Singapore() },
  { id: 'turkey', label: 'Diyanet (Türkiye)', detail: 'Fajr 18°, Isha 17°', create: () => CalculationMethod.Turkey() },
  { id: 'tehran', label: 'Institute of Geophysics, Tehran', detail: 'Fajr 17.7°, Isha 14°', create: () => CalculationMethod.Tehran() },
  { id: 'moonsighting', label: 'Moonsighting Committee Worldwide', detail: 'Fajr 18°, Isha 18°, seasonal', create: () => CalculationMethod.MoonsightingCommittee() },
]);

export const MADHABS = Object.freeze([
  { id: 'shafi', label: 'Standard', detail: "Shafi'i, Maliki, Hanbali: shadow equals the object's length" },
  { id: 'hanafi', label: 'Hanafi', detail: "Shadow equals twice the object's length" },
]);

const METHOD_BY_ID = Object.fromEntries(METHODS.map((m) => [m.id, m]));

export function isMethod(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(METHOD_BY_ID, id);
}

export function methodLabel(id) {
  return METHOD_BY_ID[id]?.label ?? METHOD_BY_ID[DEFAULT_METHOD].label;
}

const isValidDate = (d) => d instanceof Date && !Number.isNaN(d.getTime());
const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * MINUTE_MS);
const ceilMinute = (date) => new Date(Math.ceil(date.getTime() / MINUTE_MS) * MINUTE_MS);
const floorMinute = (date) => new Date(Math.floor(date.getTime() / MINUTE_MS) * MINUTE_MS);

// adhan reads only the calendar fields of this Date (in the device's zone).
// Noon keeps daylight-saving jumps at midnight from moving it to another day.
function adhanDate({ year, month, day }) {
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

function applyCommonRules(params, coordinates, madhab) {
  params.madhab = madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = HighLatitudeRule.recommended(coordinates);
  // Inside the polar circles, borrow times from the nearest latitude where
  // the Sun still rises and sets, instead of returning invalid dates.
  params.polarCircleResolution = PolarCircleResolution.AqrabBalad;
  return params;
}

function kemenagTimes(coordinates, date, madhab) {
  const params = applyCommonRules(
    new CalculationParameters('Other', KEMENAG.fajrAngle, KEMENAG.ishaAngle),
    coordinates,
    madhab
  );
  params.rounding = Rounding.None;
  // Maghrib when the Sun's centre is 1° below the horizon.
  params.maghribAngle = -KEMENAG.horizonAltitude;
  const raw = new PrayerTimes(coordinates, date, params);

  // Terbit at the same 1° altitude. adhan solves "Sun N° below the horizon
  // before noon" for Fajr, so a 1° Fajr angle gives that moment.
  const horizon = applyCommonRules(
    new CalculationParameters('Other', -KEMENAG.horizonAltitude, KEMENAG.ishaAngle),
    coordinates,
    madhab
  );
  horizon.rounding = Rounding.None;
  let sunrise = new PrayerTimes(coordinates, date, horizon).fajr;
  // Near the poles that moment may not exist; fall back to adhan's sunrise.
  const plausible =
    isValidDate(sunrise) &&
    isValidDate(raw.sunrise) &&
    sunrise <= raw.sunrise &&
    raw.sunrise - sunrise < 20 * MINUTE_MS;
  if (!plausible) sunrise = raw.sunrise;

  const { ihtiyat, dhuhrAfterTransit } = KEMENAG;
  return {
    fajr: ceilMinute(addMinutes(raw.fajr, ihtiyat)),
    sunrise: floorMinute(addMinutes(sunrise, -ihtiyat)),
    dhuhr: ceilMinute(addMinutes(raw.dhuhr, dhuhrAfterTransit)),
    asr: ceilMinute(addMinutes(raw.asr, ihtiyat)),
    maghrib: ceilMinute(addMinutes(raw.maghrib, ihtiyat)),
    isha: ceilMinute(addMinutes(raw.isha, ihtiyat)),
  };
}

function methodTimes(method, coordinates, date, madhab) {
  const params = applyCommonRules(method.create(), coordinates, madhab);
  const t = new PrayerTimes(coordinates, date, params);
  return { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

// The six times for the calendar date { year, month, day } at the place.
// Returns Date instants; format them in the place's time zone.
//
// `method` must be a concrete method: callers resolve "Automatic by
// country" with resolveMethodId() first (it needs the place's country).
// Defensively, 'auto' falls back to the Muslim World League here.
export function calculateTimes(
  { latitude, longitude },
  calendarDate,
  { method = DEFAULT_METHOD, madhab = DEFAULT_MADHAB } = {}
) {
  const coordinates = new Coordinates(latitude, longitude);
  const date = adhanDate(calendarDate);
  const chosen = isMethod(method) && method !== 'auto' ? method : 'mwl';
  const times =
    chosen === 'kemenag'
      ? kemenagTimes(coordinates, date, madhab)
      : methodTimes(METHOD_BY_ID[chosen], coordinates, date, madhab);
  return Object.freeze(times);
}
