import { describe, expect, it } from 'vitest';
import { ALL_REGIONS, normalize, searchRegions, toPlace } from '../src/services/regionSearch';
import { DEFAULT_PLACE } from '../src/services/places';

describe('offline region search', () => {
  it('covers all 514 kabupaten/kota in all three time zones', () => {
    expect(ALL_REGIONS).toHaveLength(514);
    expect(new Set(ALL_REGIONS.map((r) => r.timeZone))).toEqual(new Set(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']));
    expect(ALL_REGIONS.every((r) => r.region && r.country === 'Indonesia')).toBe(true);
  });

  it('"batam" finds Kota Batam first, with the same data as the default place', () => {
    const [first] = searchRegions('batam');
    expect(toPlace(first)).toEqual({ ...DEFAULT_PLACE });
  });

  it('"jakarta" lists the Jakarta cities', () => {
    const names = searchRegions('jakarta').map((r) => r.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'Kota Administrasi Jakarta Pusat',
        'Kota Administrasi Jakarta Utara',
        'Kota Administrasi Jakarta Barat',
        'Kota Administrasi Jakarta Selatan',
        'Kota Administrasi Jakarta Timur',
      ])
    );
    expect(searchRegions('jakarta pusat')[0].name).toBe('Kota Administrasi Jakarta Pusat');
  });

  it('prefers Kota on ties and honours a typed "kabupaten"', () => {
    expect(searchRegions('bogor').map((r) => r.name).slice(0, 2)).toEqual(['Kota Bogor', 'Kabupaten Bogor']);
    expect(searchRegions('kabupaten bogor')[0].name).toBe('Kabupaten Bogor');
    expect(searchRegions('kab bogor')[0].name).toBe('Kabupaten Bogor');
  });

  it('ignores case, accents and punctuation', () => {
    expect(normalize('  Kota  YOGYAKARTA! ')).toBe('kota yogyakarta');
    expect(searchRegions('YOGYAKÁRTA')[0].name).toBe('Kota Yogyakarta');
    expect(searchRegions('tanjung pinang')[0].name).toBe('Kota Tanjung Pinang');
  });

  it('finds regions in WITA and WIT with their own time zone', () => {
    expect(searchRegions('makassar')[0]).toMatchObject({ name: 'Kota Makassar', timeZone: 'Asia/Makassar' });
    expect(searchRegions('jayapura')[0]).toMatchObject({ name: 'Kota Jayapura', timeZone: 'Asia/Jayapura' });
  });

  it('matches a province when no name does', () => {
    const results = searchRegions('kepulauan riau', 10);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.region === 'Kepulauan Riau')).toBe(true);
  });

  it('returns nothing for empty or unknown queries, and respects the limit', () => {
    expect(searchRegions('')).toEqual([]);
    expect(searchRegions('kota')).toEqual([]);
    expect(searchRegions('zzzz')).toEqual([]);
    expect(searchRegions('a', 5)).toHaveLength(5);
  });
});
