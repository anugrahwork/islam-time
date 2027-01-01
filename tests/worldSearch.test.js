import { describe, expect, it } from 'vitest';
import { searchPlaces, normalize, toPlace, WORLD_PLACES, KEMENAG_PLACES } from '../src/services/worldSearch';
import { DEFAULT_PLACE } from '../src/services/places';

describe('worldwide city search', () => {
  it('holds about 12,000 cities in the world (plus the 514 Kemenag regions)', () => {
    expect(WORLD_PLACES.length).toBeGreaterThan(11000);
    expect(WORLD_PLACES.length).toBeLessThan(13000);
    expect(KEMENAG_PLACES).toHaveLength(514);
  });

  it('each city has a country, coordinates, a valid time zone and a population bucket', () => {
    for (const p of WORLD_PLACES) {
      expect(p.country.length).toBeGreaterThan(0);
      expect(p.latitude).toBeGreaterThanOrEqual(-90);
      expect(p.latitude).toBeLessThanOrEqual(90);
      expect(p.longitude).toBeGreaterThanOrEqual(-180);
      expect(p.longitude).toBeLessThanOrEqual(180);
      expect(p.population).toMatch(/^(1B\+|100M|10M|5M|1M|500k|100k|50k)$/);
      expect(() => new Intl.DateTimeFormat('en-US', { timeZone: p.timeZone })).not.toThrow();
    }
  });

  it('finds the required cities with their own time zones', () => {
    const cases = [
      ['london', 'London', 'Europe/London'],
      ['new york', 'New York City', 'America/New_York'],
      ['tokyo', 'Tokyo', 'Asia/Tokyo'],
      ['makkah', 'Makkah', 'Asia/Riyadh'],
      ['batam', 'Kota Batam', 'Asia/Jakarta'],
    ];
    for (const [query, name, zone] of cases) {
      const [first] = searchPlaces(query);
      expect(first, `query ${query}`).toBeTruthy();
      expect(first.name, `query ${query}`).toBe(name);
      expect(first.timeZone, `query ${query}`).toBe(zone);
    }
  });

  it('alternate spellings find the same city (Mecca/Makkah, Peking/Beijing, München/Munich)', () => {
    const mecca = searchPlaces('mecca')[0];
    expect(mecca.name).toBe('Makkah');
    expect(mecca.country).toBe('Saudi Arabia');
    const peking = searchPlaces('peking')[0];
    expect(peking.name).toBe('Beijing');
    expect(searchPlaces('münchen')[0].name).toBe('Munich');
  });

  it('London, New York and Tokyo arrive with the right country and a usable place', () => {
    const london = toPlace(searchPlaces('london')[0]);
    expect(london).toMatchObject({
      kind: 'city',
      name: 'London',
      country: 'United Kingdom',
      timeZone: 'Europe/London',
    });
    expect(Math.abs(london.latitude - 51.5)).toBeLessThan(0.2);
    expect(Math.abs(london.longitude - -0.1)).toBeLessThan(0.2);
    const nyc = toPlace(searchPlaces('new york')[0]);
    expect(nyc.country).toBe('United States');
    expect(nyc.timeZone).toBe('America/New_York');
    const tokyo = toPlace(searchPlaces('tokyo')[0]);
    expect(tokyo.country).toBe('Japan');
  });

  it('Kota Batam is the Kemenag region, first for "batam", matching the default place', () => {
    const [first] = searchPlaces('batam');
    expect(first.kind).toBe('region');
    expect(first.region).toBe('Kepulauan Riau');
    expect(toPlace(first)).toEqual({ ...DEFAULT_PLACE });
  });

  it('Indonesia resolves to the 514 Kemenag regions, not GeoNames cities', () => {
    expect(WORLD_PLACES.some((p) => p.country === 'Indonesia')).toBe(false);
    expect(searchPlaces('jakarta')[0].kind).toBe('region');
    expect(searchPlaces('jakarta pusat')[0].name).toBe('Kota Administrasi Jakarta Pusat');
    expect(searchPlaces('surabaya')[0]).toMatchObject({ kind: 'region', timeZone: 'Asia/Jakarta' });
    expect(searchPlaces('jayapura')[0]).toMatchObject({ kind: 'region', timeZone: 'Asia/Jayapura' });
  });

  it('prefers Kota on ties and honours a typed "kabupaten"', () => {
    expect(searchPlaces('bogor').map((r) => r.name).slice(0, 2)).toEqual(['Kota Bogor', 'Kabupaten Bogor']);
    expect(searchPlaces('kabupaten bogor')[0].name).toBe('Kabupaten Bogor');
  });

  it('ignores case, accents and punctuation', () => {
    expect(normalize('  NEW  YORK! ')).toBe('new york');
    expect(searchPlaces('münchen')[0].name).toBe('Munich');
    expect(searchPlaces('sao paulo')[0].name).toBe('Sao Paulo');
  });

  it('bigger cities come first on ties', () => {
    // The five Jakarta regions all match "jakarta"; the official Kemenag
    // coordinates are those of Jakarta Pusat, searched directly by name.
    const jakarta = searchPlaces('jakarta');
    for (const name of ['Kota Administrasi Jakarta Pusat', 'Kota Administrasi Jakarta Barat', 'Kota Administrasi Jakarta Timur', 'Kota Administrasi Jakarta Utara', 'Kota Administrasi Jakarta Selatan']) {
      expect(jakarta.map((r) => r.name)).toContain(name);
    }
    expect(searchPlaces('jakarta pusat')[0].name).toBe('Kota Administrasi Jakarta Pusat');
    // "kingston": Jamaica's capital outranks Canada's much smaller city.
    expect(searchPlaces('kingston').map((r) => r.name)[0]).toBe('Kingston');
    expect(searchPlaces('kingston')[0].country).toBe('Jamaica');
    // "london": the United Kingdom's capital before Canada's London.
    expect(searchPlaces('london')[0]).toMatchObject({ name: 'London', country: 'United Kingdom', timeZone: 'Europe/London' });
    // "san jose": California's ~1M city outranks Costa Rica's smaller capital.
    expect(searchPlaces('san jose')[0].country).toBe('United States');
    expect(searchPlaces('san jose')[1].country).toBe('Costa Rica');
  });

  it('returns nothing for empty or unknown queries, and respects the limit', () => {
    expect(searchPlaces('')).toEqual([]);
    expect(searchPlaces('kota')).toEqual([]);
    expect(searchPlaces('zzzz')).toEqual([]);
    expect(searchPlaces('san', 5)).toHaveLength(5);
  });
});