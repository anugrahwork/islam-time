import { describe, expect, it } from 'vitest';
import { KEMENAG_PLACES, normalize, searchPlaces, toPlace } from '../src/services/worldSearch';
import { DEFAULT_PLACE } from '../src/services/places';

describe('the 514 Kemenag regions inside the worldwide search', () => {
  it('cover all 514 kabupaten/kota in all three time zones', () => {
    expect(KEMENAG_PLACES).toHaveLength(514);
    expect(new Set(KEMENAG_PLACES.map((r) => r.timeZone))).toEqual(new Set(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']));
    expect(KEMENAG_PLACES.every((r) => r.region && r.country === 'Indonesia' && r.countryCode === 'ID')).toBe(true);
  });

  it('"batam" finds Kota Batam first, with the same data as the default place', () => {
    const [first] = searchPlaces('batam');
    expect(toPlace(first)).toEqual({ ...DEFAULT_PLACE });
  });

  it('"jakarta" lists the Jakarta cities', () => {
    const names = searchPlaces('jakarta').map((r) => r.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'Kota Administrasi Jakarta Pusat',
        'Kota Administrasi Jakarta Utara',
        'Kota Administrasi Jakarta Barat',
        'Kota Administrasi Jakarta Selatan',
        'Kota Administrasi Jakarta Timur',
      ])
    );
    expect(searchPlaces('jakarta pusat')[0].name).toBe('Kota Administrasi Jakarta Pusat');
  });

  it('prefers Kota on ties and honours a typed "kabupaten" or "kab"', () => {
    expect(searchPlaces('bogor').map((r) => r.name).slice(0, 2)).toEqual(['Kota Bogor', 'Kabupaten Bogor']);
    expect(searchPlaces('kabupaten bogor')[0].name).toBe('Kabupaten Bogor');
    expect(searchPlaces('kab bogor')[0].name).toBe('Kabupaten Bogor');
  });

  it('ignores case, accents and punctuation', () => {
    expect(normalize('  Kota  YOGYAKARTA! ')).toBe('kota yogyakarta');
    expect(searchPlaces('YOGYAKÁRTA')[0].name).toBe('Kota Yogyakarta');
    expect(searchPlaces('tanjung pinang')[0].name).toBe('Kota Tanjung Pinang');
  });

  it('finds regions in WITA and WIT with their own time zone', () => {
    expect(searchPlaces('makassar')[0]).toMatchObject({ name: 'Kota Makassar', timeZone: 'Asia/Makassar' });
    expect(searchPlaces('jayapura')[0]).toMatchObject({ name: 'Kota Jayapura', timeZone: 'Asia/Jayapura' });
  });

  it('matches a province when no name does', () => {
    const results = searchPlaces('kepulauan riau', 10);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.region === 'Kepulauan Riau')).toBe(true);
  });

  it('returns nothing for empty or unknown queries, and respects the limit', () => {
    expect(searchPlaces('')).toEqual([]);
    expect(searchPlaces('kota')).toEqual([]);
    expect(searchPlaces('zzzz')).toEqual([]);
    expect(searchPlaces('a', 5)).toHaveLength(5);
  });
});