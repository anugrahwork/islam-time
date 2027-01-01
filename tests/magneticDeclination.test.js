// @vitest-environment node
//
// The compass corrects magnetic north to true north with the official World
// Magnetic Model 2025 (WMM2025, NOAA NCEI + British Geological Survey,
// coefficients dated 11/13/2024). The model is validated against every
// official test value NOAA publishes with WMM2025 — 100 points printed to
// six decimals in WMM2025_TestValues.txt plus the 12 published rounded
// points in WMM2025_TEST_VALUES.txt — 112 in total. The official files are
// kept byte-for-byte in tests/fixtures/wmm2025/ (public domain, US
// government work).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  WMM2025,
  WMM2025_EDITION_DATE,
  WMM2025_EPOCH,
  WMM2025_VALID_UNTIL,
} from '../src/data/wmm2025';
import { decimalYear, magneticDeclination, magneticElements } from '../src/services/magneticDeclination';

const FIXTURES = new URL('./fixtures/wmm2025/', import.meta.url);

// A decimal year (2027.5 = noon on 2 July 2027) as an instant. The official
// files use whole and half years; the exact hour does not matter at the
// tolerances below.
const atDate = (decimal) => {
  const year = Math.floor(decimal);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInYear = 365 + (leap ? 1 : 0);
  return new Date(Date.UTC(year, 0, 1 + (decimal - year) * daysInYear, 12));
};

function readHundred() {
  const text = readFileSync(new URL('WMM2025_TestValues.txt', FIXTURES), 'utf8');
  return text
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [date, altitude, lat, lon, d, i, h, x, y, z, f, dd, di, dh, dx, dy, dz, df] = line.split(/\s+/).map(Number);
      return { date, altitude, lat, lon, d, i, h, x, y, z, f, dd, di, dh, dx, dy, dz, df };
    });
}

function readTwelve() {
  const text = readFileSync(new URL('WMM2025_TEST_VALUES.txt', FIXTURES), 'utf8');
  return text
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [date, height, lat, lon, x, y, z, h, f, i, d] = line.trim().split(/\s+/).map(Number);
      return { date, height, lat, lon, x, y, z, h, f, i, d };
    });
}

describe('WMM2025 coefficients', () => {
  it('are the official model, edition 11/13/2024, valid 2025.0 to 2030.0', () => {
    expect(WMM2025_EPOCH).toBe(2025);
    expect(WMM2025_EDITION_DATE).toBe('11/13/2024');
    expect(WMM2025_VALID_UNTIL).toBe(2030);
    // The first coefficient is the model's dominant dipole term, printed by
    // NOAA in the WMM2025.COF (index 1 = n1, m0).
    expect(WMM2025.coefficients.g[1]).toBe(-29351.8);
  });
});

describe('all 112 official NOAA WMM2025 test values', () => {
  const hundred = readHundred();
  const twelve = readTwelve();

  it('the fixture files hold 100 + 12 points', () => {
    expect(hundred.length).toBe(100);
    expect(twelve.length).toBe(12);
  });

  it('100-point set: every component matches; declination within 0.005°', () => {
    for (const row of hundred) {
      const got = magneticElements(row.lat, row.lon, { altitudeKm: row.altitude, decimalYear: row.date });
      expect(Math.abs(got.declination - row.d)).toBeLessThan(0.005);
      expect(Math.abs(got.inclination - row.i)).toBeLessThan(0.005);
      expect(Math.abs(got.X - row.x)).toBeLessThan(0.05);
      expect(Math.abs(got.Y - row.y)).toBeLessThan(0.05);
      expect(Math.abs(got.Z - row.z)).toBeLessThan(0.05);
      expect(Math.abs(got.H - row.h)).toBeLessThan(0.05);
      expect(Math.abs(got.F - row.f)).toBeLessThan(0.05);
      expect(Math.abs(got.declinationRate - row.dd)).toBeLessThan(0.005);
      expect(Math.abs(got.inclinationRate - row.di)).toBeLessThan(0.005);
      expect(Math.abs(got.hRate - row.dh)).toBeLessThan(0.05);
      expect(Math.abs(got.xRate - row.dx)).toBeLessThan(0.05);
      expect(Math.abs(got.yRate - row.dy)).toBeLessThan(0.05);
      expect(Math.abs(got.zRate - row.dz)).toBeLessThan(0.05);
      expect(Math.abs(got.fRate - row.df)).toBeLessThan(0.05);
    }
  });

  it('12 published points: matches the rounded official values', () => {
    for (const row of twelve) {
      const got = magneticElements(row.lat, row.lon, { altitudeKm: row.height, decimalYear: row.date });
      // The official sheet prints nT to 0.1 and angles to 0.01, so the
      // printed value may itself be up to half that from the model.
      expect(Math.abs(got.declination - row.d)).toBeLessThan(0.01);
      expect(Math.abs(got.inclination - row.i)).toBeLessThan(0.01);
      expect(Math.abs(got.X - row.x)).toBeLessThan(0.1);
      expect(Math.abs(got.Y - row.y)).toBeLessThan(0.1);
      expect(Math.abs(got.Z - row.z)).toBeLessThan(0.1);
      expect(Math.abs(got.H - row.h)).toBeLessThan(0.1);
      expect(Math.abs(got.F - row.f)).toBeLessThan(0.1);
    }
  });
});

describe('declination helper', () => {
  it('returns the east-positive angle between true and magnetic north', () => {
    // Values at the two places the app opens on, from the model as
    // validated above (declination at Kota Batam and Jakarta Pusat in
    // January 2027, a few tenths of a degree east of north).
    const d = magneticDeclination(1.12647, 104.05296, { date: new Date('2027-01-01T00:00:00Z') });
    expect(d).toBeCloseTo(0.264, 2);
    expect(magneticDeclination(-6.17291, 106.8187, { date: new Date('2027-01-01T00:00:00Z') })).toBeCloseTo(0.653, 2);
    // West of the agonic line the declination is negative (east coast of
    // the United States).
    expect(magneticDeclination(40.7128, -74.006, { date: new Date('2027-01-01T00:00:00Z') })).toBeLessThan(-12);
  });

  it('clamps dates to the 2025.0–2030.0 validity window', () => {
    const in2024 = magneticDeclination(0, 120, { date: new Date('2024-06-01T00:00:00Z') });
    const at2025 = magneticDeclination(0, 120, { date: new Date('2025-01-01T00:00:00Z') });
    const late = magneticDeclination(0, 120, { date: new Date('2035-06-01T00:00:00Z') });
    expect(in2024).toBeCloseTo(at2025, 6);
    expect(late).toBeCloseTo(magneticDeclination(0, 120, { date: new Date('2030-01-01T00:00:00Z') }), 6);
  });

  it('converts calendar dates to decimal years like the NOAA library', () => {
    expect(decimalYear(new Date(2025, 0, 1))).toBeCloseTo(2025.0, 9);
    expect(decimalYear(new Date(2025, 11, 31))).toBeCloseTo(2025.99726027397, 6);
    expect(decimalYear(new Date(2028, 5, 30))).toBeCloseTo(2028 + 181 / 366, 9); // leap year
  });
});