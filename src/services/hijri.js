// src/services/hijri.js
//
// The Hijri date for a place's calendar day.
//
// With the Kemenag method (the default) the date follows Kalender Hijriah
// Indonesia as published by Kemenag's SIHAT (src/data/hijri-kemenag.js).
// With any other method, or outside that table, it follows the Umm al-Qura
// calendar built into the browser. Either way the date is matched to the
// civil day, the way printed calendars show it; the Islamic day itself
// begins at Maghrib.

import { FIRST_DAY, FIRST_YEAR, MONTH_LENGTHS, OFFICIAL_UNTIL } from '../data/hijri-kemenag';

export const HIJRI_MONTHS = Object.freeze([
  'Muharram', 'Safar', 'Rabi’ al-Awwal', 'Rabi’ al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah',
  'Rajab', 'Sha’ban', 'Ramadan', 'Shawwal', 'Dhu al-Qa’dah', 'Dhu al-Hijjah',
]);

export const HIJRI_MONTHS_AR = Object.freeze([
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة',
]);

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = ({ year, month, day }) => Math.round(Date.UTC(year, month - 1, day) / DAY_MS);

// Month starts as day numbers, built once from the table.
const MONTH_STARTS = [];
let TABLE_END = 0;
{
  const [y, m, d] = FIRST_DAY.split('-').map(Number);
  let start = dayNumber({ year: y, month: m, day: d });
  for (let year = FIRST_YEAR; MONTH_LENGTHS[year]; year++) {
    MONTH_LENGTHS[year].forEach((length, i) => {
      MONTH_STARTS.push({ year, month: i + 1, start, length });
      start += length;
    });
  }
  TABLE_END = start;
}

function isOfficial(year, month) {
  return year < OFFICIAL_UNTIL.year || (year === OFFICIAL_UNTIL.year && month <= OFFICIAL_UNTIL.month);
}

// { year, month, day, calendar: 'kemenag', official } or null outside the table.
export function kemenagHijri(calendarDate) {
  const n = dayNumber(calendarDate);
  if (!MONTH_STARTS.length || n < MONTH_STARTS[0].start || n >= TABLE_END) return null;
  let lo = 0;
  let hi = MONTH_STARTS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (MONTH_STARTS[mid].start <= n) lo = mid;
    else hi = mid - 1;
  }
  const month = MONTH_STARTS[lo];
  return {
    year: month.year,
    month: month.month,
    day: n - month.start + 1,
    calendar: 'kemenag',
    official: isOfficial(month.year, month.month),
  };
}

let ummAlQuraFormatter;

// { year, month, day, calendar: 'umalqura' } or null if the browser lacks it.
export function ummAlQuraHijri({ year, month, day }) {
  try {
    ummAlQuraFormatter ??= new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
    if (!ummAlQuraFormatter.resolvedOptions().calendar.startsWith('islamic')) return null;
    const parts = {};
    for (const p of ummAlQuraFormatter.formatToParts(new Date(Date.UTC(year, month - 1, day, 12)))) {
      if (p.type === 'year' || p.type === 'month' || p.type === 'day') {
        parts[p.type] = Number(p.value.replace(/[^0-9]/g, ''));
      }
    }
    if (!(parts.year > 0 && parts.month >= 1 && parts.month <= 12 && parts.day >= 1 && parts.day <= 30)) return null;
    return { year: parts.year, month: parts.month, day: parts.day, calendar: 'umalqura', official: false };
  } catch {
    return null;
  }
}

export function hijriDate(calendarDate, method = 'kemenag') {
  if (method === 'kemenag') return kemenagHijri(calendarDate) ?? ummAlQuraHijri(calendarDate);
  return ummAlQuraHijri(calendarDate);
}

// "23 Rajab 1448 AH"
export function formatHijri(h) {
  return h ? `${h.day} ${HIJRI_MONTHS[h.month - 1]} ${h.year} AH` : '';
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arabicNumber = (n) => String(n).replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)]);

// "٢٣ رجب ١٤٤٨ هـ"
export function formatHijriArabic(h) {
  return h ? `${arabicNumber(h.day)} ${HIJRI_MONTHS_AR[h.month - 1]} ${arabicNumber(h.year)} هـ` : '';
}
