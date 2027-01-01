// Calculated times against the official Kemenag RI schedules (SIHAT).
// The fixture is raw official data; see docs/calculation.md for how it was
// fetched and scripts/fetch-kemenag.mjs to refresh it.

import { afterEach, describe, expect, it } from 'vitest';
import fixture from './fixtures/kemenag-2027.json';
import { KEMENAG, METHODS, PRAYER_IDS, calculateTimes } from '../src/services/prayerTimes';
import { nextEvent } from '../src/services/schedule';
import { formatClock } from '../src/services/time';

// Fixture order: Subuh, Terbit, Dzuhur, Ashar, Maghrib, Isya.
const ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const parseDate = (key) => {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month, day };
};

// Every (region, day, prayer) with its difference in minutes, calculated - official.
function compare(regionId) {
  const region = fixture.regions[regionId];
  const rows = [];
  for (const [key, line] of Object.entries(region.days)) {
    const official = line.split(' ');
    // The Kemenag suite pins down that one method; the app itself resolves
    // "Automatic by country" to it for Indonesia (see App and
    // resolveMethodId in prayerTimes.js).
    const times = calculateTimes(region, parseDate(key), { method: 'kemenag' });
    ORDER.forEach((id, i) => {
      const calculated = formatClock(times[id], region.timeZone);
      rows.push({ key, id, official: official[i], calculated, diff: toMinutes(calculated) - toMinutes(official[i]) });
    });
  }
  return rows;
}

const offBy = (rows, limit) => rows.filter((r) => Math.abs(r.diff) > limit);

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});

describe('Kemenag RI parameters', () => {
  it('are the ones verified against the official schedules', () => {
    expect(KEMENAG).toEqual({ fajrAngle: 20, ishaAngle: 18, horizonAltitude: -1, ihtiyat: 2, dhuhrAfterTransit: 3 });
  });
});

describe('Kemenag RI method matches the official SIHAT schedules for 2027', () => {
  it('uses the same coordinates as the official schedules', () => {
    expect(fixture.regions[2171]).toMatchObject({ name: 'Kota Batam', latitude: 1.12647, longitude: 104.05296 });
    expect(fixture.regions[3171]).toMatchObject({ name: 'Kota Administrasi Jakarta Pusat', latitude: -6.17291, longitude: 106.8187 });
  });

  it('Kota Batam: all six times on all 365 days are within 1 minute', () => {
    const rows = compare(2171);
    expect(rows).toHaveLength(365 * 6);
    expect(offBy(rows, 1)).toEqual([]);
  });

  it('Kota Administrasi Jakarta Pusat: all six times on all 365 days are within 1 minute', () => {
    const rows = compare(3171);
    expect(rows).toHaveLength(365 * 6);
    expect(offBy(rows, 1)).toEqual([]);
  });

  it('ten more regions across WIB, WITA and WIT (June and December) are within 1 minute', () => {
    const ids = Object.keys(fixture.regions).filter((id) => id !== '2171' && id !== '3171');
    expect(ids).toHaveLength(10);
    expect(new Set(ids.map((id) => fixture.regions[id].timeZone))).toEqual(
      new Set(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'])
    );
    const rows = ids.flatMap((id) => compare(id).map((r) => ({ region: id, ...r })));
    expect(rows).toHaveLength(10 * 61 * 6);
    expect(offBy(rows, 1)).toEqual([]);
  });

  it('matches to the minute at least 98% of the time; every difference is a single minute', () => {
    const rows = [...compare(2171), ...compare(3171)];
    const exact = rows.filter((r) => r.diff === 0).length;
    expect(exact / rows.length).toBeGreaterThanOrEqual(0.98);
    expect(rows.filter((r) => r.diff !== 0).every((r) => Math.abs(r.diff) === 1)).toBe(true);
  });

  it.each([
    [2171, '2027-01-01', '04:44 06:02 12:11 15:35 18:12 19:26'],
    [2171, '2027-06-21', '04:38 05:57 12:09 15:34 18:14 19:29'],
    [3171, '2027-03-01', '04:43 05:55 12:09 15:12 18:15 19:24'],
    [3171, '2027-09-01', '04:38 05:50 11:56 15:14 17:56 19:05'],
  ])('region %i on %s gives exactly the official times', (id, key, expected) => {
    const region = fixture.regions[id];
    expect(fixture.regions[id].days[key]).toBe(expected);
    const times = calculateTimes(region, parseDate(key), { method: 'kemenag' });
    expect(ORDER.map((p) => formatClock(times[p], region.timeZone)).join(' ')).toBe(expected);
  });

  it.each([
    ['UTC', 0],
    ['Asia/Jakarta', -420],
    ['America/Los_Angeles', 480],
    ['Pacific/Kiritimati', -840],
    ['Europe/London', 0],
  ])(
    'gives the same result when the device is set to %s',
    (tz, offset) => {
      process.env.TZ = tz;
      // The zone change really took effect in this process.
      expect(new Date(2027, 0, 1, 12).getTimezoneOffset()).toBe(offset);
      const region = fixture.regions[2171];
      const times = calculateTimes(region, { year: 2027, month: 1, day: 1 }, { method: 'kemenag' });
      expect(ORDER.map((p) => formatClock(times[p], region.timeZone)).join(' ')).toBe(region.days['2027-01-01']);
    }
  );
});

describe('other methods and the Asr madhab', () => {
  const batam = fixture.regions[2171];
  const date = { year: 2027, month: 1, day: 1 };

  it('Hanafi Asr comes later than the standard Asr; nothing else moves', () => {
    const standard = calculateTimes(batam, date, { madhab: 'shafi' });
    const hanafi = calculateTimes(batam, date, { madhab: 'hanafi' });
    const lateBy = (hanafi.asr - standard.asr) / 60000;
    expect(lateBy).toBeGreaterThan(40);
    expect(lateBy).toBeLessThan(90);
    for (const id of PRAYER_IDS.filter((p) => p !== 'asr')) expect(hanafi[id]).toEqual(standard[id]);
  });

  it.each(METHODS.map((m) => m.id))('%s gives six valid times in order for Batam, Jakarta and Oslo in June', (method) => {
    const places = [batam, fixture.regions[3171], { latitude: 59.91, longitude: 10.75 }];
    for (const place of places) {
      const times = calculateTimes(place, { year: 2027, month: 6, day: 21 }, { method });
      const values = PRAYER_IDS.map((id) => times[id].getTime());
      expect(values.every(Number.isFinite)).toBe(true);
      expect([...values].sort((a, b) => a - b)).toEqual(values);
    }
  });

  // Inside the Arctic Circle in June the Sun never sets. adhan then borrows
  // times from the nearest latitude where it does (Aqrab al-Bilad). Those
  // are approximations, and fixed minute adjustments can even swap Fajr and
  // Sunrise there (docs/calculation.md), so only validity is promised, and
  // that the countdown always has a next time to show.
  it.each(METHODS.map((m) => m.id))('%s still gives six valid times under the midnight sun (Tromsø, June)', (method) => {
    const tromso = { latitude: 69.65, longitude: 18.96 };
    const opts = { method };
    const today = calculateTimes(tromso, { year: 2027, month: 6, day: 21 }, opts);
    const tomorrow = calculateTimes(tromso, { year: 2027, month: 6, day: 22 }, opts);
    expect(PRAYER_IDS.map((id) => today[id].getTime()).every(Number.isFinite)).toBe(true);
    const start = Date.UTC(2027, 5, 20, 22); // local midnight (CEST)
    for (let m = 0; m < 24 * 60; m += 5) {
      const now = new Date(start + m * 60000);
      expect(nextEvent(now, today, tomorrow).time.getTime()).toBeGreaterThan(now.getTime());
    }
  });

  it('an unknown method falls back to Kemenag RI', () => {
    expect(calculateTimes(batam, date, { method: 'nope' })).toEqual(calculateTimes(batam, date));
  });

  it('Muslim World League (Fajr 18°) puts Fajr later than Kemenag (Fajr 20°)', () => {
    const kemenag = calculateTimes(batam, date, { method: 'kemenag' });
    const mwl = calculateTimes(batam, date, { method: 'mwl' });
    expect(mwl.fajr.getTime()).toBeGreaterThan(kemenag.fajr.getTime());
  });
});
