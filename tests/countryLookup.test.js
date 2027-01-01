// @vitest-environment node
//
// The offline country lookup behind "Automatic by country" for "My
// location": a 1Â°Ã—1Â° grid of nearest-city country labels bundled from the
// GeoNames cities15000 dataset (see scripts/fetch-world-cities.mjs).

import { describe, expect, it } from 'vitest';
import { countryFromCoordinates } from '../src/services/countryLookup';
import { resolveMethodId } from '../src/services/prayerTimes';

describe('countryFromCoordinates', () => {
  it("labels the world's major cities with their country", () => {
    const cases = [
      [1.12647, 104.05296, 'ID'], // Kota Batam, Kemenag coordinates
      [-6.17291, 106.8187, 'ID'], // Jakarta Pusat
      [51.5072, -0.1276, 'GB'], // London
      [40.7143, -74.006, 'US'], // New York City
      [35.68, 139.69, 'JP'], // Tokyo
      [21.4225, 39.8262, 'SA'], // Makkah
      [48.85, 2.35, 'FR'], // Paris
      [-33.87, 151.21, 'AU'], // Sydney
      [-23.55, -46.63, 'BR'], // SÃ£o Paulo
      [34.05, -118.24, 'US'], // Los Angeles
      [55.75, 37.62, 'RU'], // Moscow
    ];
    for (const [lat, lon, expected] of cases) {
      expect(countryFromCoordinates(lat, lon), `${lat}, ${lon}`).toBe(expected);
    }
  });

  it('tolerates latitude and longitude extremes', () => {
    expect(countryFromCoordinates(-90, 0).length).toBeGreaterThan(0);
    expect(countryFromCoordinates(90, 0).length).toBeGreaterThan(0);
    expect(countryFromCoordinates(0, 180).length).toBeGreaterThan(0);
    expect(countryFromCoordinates(0, -180).length).toBeGreaterThan(0);
  });
});

describe('Automatic by country (resolveMethodId)', () => {
  it('keeps an explicit method as it is', () => {
    expect(resolveMethodId('mwl', { countryCode: 'ID' })).toBe('mwl');
    expect(resolveMethodId('kemenag', { countryCode: 'GB' })).toBe('kemenag');
  });

  it("resolves the automatic method from the place's country code", () => {
    expect(resolveMethodId('auto', { countryCode: 'ID' })).toBe('kemenag');
    expect(resolveMethodId('auto', { countryCode: 'SA' })).toBe('makkah');
    expect(resolveMethodId('auto', { countryCode: 'GB' })).toBe('moonsighting');
    expect(resolveMethodId('auto', { countryCode: 'US' })).toBe('isna');
    expect(resolveMethodId('auto', { countryCode: 'EG' })).toBe('egypt');
    expect(resolveMethodId('auto', { countryCode: 'PK' })).toBe('karachi');
    expect(resolveMethodId('auto', { countryCode: 'IR' })).toBe('tehran');
    expect(resolveMethodId('auto', { countryCode: 'TR' })).toBe('turkey');
    expect(resolveMethodId('auto', { countryCode: 'AE' })).toBe('dubai');
    expect(resolveMethodId('auto', { countryCode: 'QA' })).toBe('qatar');
    expect(resolveMethodId('auto', { countryCode: 'KW' })).toBe('kuwait');
    expect(resolveMethodId('auto', { countryCode: 'SG' })).toBe('singapore');
    expect(resolveMethodId('auto', { countryCode: 'MY' })).toBe('singapore');
    expect(resolveMethodId('auto', { countryCode: 'CA' })).toBe('isna');
    expect(resolveMethodId('auto', { countryCode: 'IN' })).toBe('karachi');
  });

  it('falls back to the Muslim World League for unknown countries', () => {
    expect(resolveMethodId('auto', { countryCode: 'ZZ' })).toBe('mwl');
    expect(resolveMethodId('auto', {})).toBe('mwl');
  });

  it('"My location" resolves offline through the country grid', () => {
    // Batam's coordinates -> Indonesia -> Kemenag, with no country code.
    expect(resolveMethodId('auto', { latitude: 1.12647, longitude: 104.05296 })).toBe('kemenag');
    expect(resolveMethodId('auto', { latitude: 51.5, longitude: -0.13 })).toBe('moonsighting');
    expect(resolveMethodId('auto', { latitude: 35.68, longitude: 139.69 })).toBe('mwl'); // Japan uses MWL
    expect(resolveMethodId('auto', { latitude: 40.71, longitude: -74.0 })).toBe('isna');
  });
});
