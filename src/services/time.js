// src/services/time.js
//
// Calendar dates and clock readings at a place, whatever time zone the
// device itself is set to. Prayer times are absolute instants (Date objects);
// this module turns them into what a clock at the place shows.

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const formatters = new Map();

function partsFormatter(timeZone) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

// The device's own zone, for "Use my location" (the device is at the place).
export function deviceTimeZone() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(zone) ? zone : 'UTC';
  } catch {
    return 'UTC';
  }
}

// { year, month, day, hour, minute, second } as a clock at the place reads.
export function zonedParts(date, timeZone) {
  const out = {};
  for (const part of partsFormatter(timeZone).formatToParts(date)) {
    if (part.type !== 'literal') out[part.type] = Number(part.value);
  }
  // Some engines still write midnight as 24 with hourCycle h23.
  if (out.hour === 24) out.hour = 0;
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour,
    minute: out.minute,
    second: out.second,
  };
}

// The calendar date at the place: { year, month, day }.
export function zonedDate(date, timeZone) {
  const { year, month, day } = zonedParts(date, timeZone);
  return { year, month, day };
}

// Calendar arithmetic without time zones: { 2027, 1, 31 } + 1 -> { 2027, 2, 1 }.
export function addDays({ year, month, day }, days) {
  const d = new Date(Date.UTC(year, month - 1, day) + days * DAY_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function dateKey({ year, month, day }) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const pad2 = (n) => String(n).padStart(2, '0');

// "04:44" in the place's time, 24-hour clock. Invalid dates become "--:--".
export function formatClock(date, timeZone) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '--:--';
  const { hour, minute } = zonedParts(date, timeZone);
  return `${pad2(hour)}:${pad2(minute)}`;
}

// Minutes the place is ahead of UTC at that instant (WIB: 420).
export function utcOffsetMinutes(date, timeZone) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / MINUTE_MS);
}

const INDONESIAN_ZONES = {
  'Asia/Jakarta': 'WIB',
  'Asia/Pontianak': 'WIB',
  'Asia/Makassar': 'WITA',
  'Asia/Jayapura': 'WIT',
};

// "WIB (UTC+7)", "UTC+5:30", "UTC".
export function zoneLabel(date, timeZone) {
  const offset = utcOffsetMinutes(date, timeZone);
  const sign = offset < 0 ? '−' : '+';
  const abs = Math.abs(offset);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  const utc = offset === 0 ? 'UTC' : `UTC${sign}${hours}${minutes ? `:${pad2(minutes)}` : ''}`;
  const local = INDONESIAN_ZONES[timeZone];
  return local ? `${local} (${utc})` : utc;
}

// "Friday, 1 January 2027" for the place's calendar date.
export function formatLongDate({ year, month, day }) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}
