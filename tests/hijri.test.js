import { describe, expect, it } from 'vitest';
import { FIRST_YEAR, MONTH_LENGTHS } from '../src/data/hijri-kemenag';
import { formatHijri, formatHijriArabic, hijriDate, kemenagHijri, ummAlQuraHijri } from '../src/services/hijri';

const d = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day };
};

// Official month starts shown on SIHAT's Kalender Hijriah page (Kemenag),
// retrieved 2027-01-01.
const OFFICIAL_STARTS = {
  '1447-1': '2025-06-27', '1447-2': '2025-07-26', '1447-3': '2025-08-25', '1447-4': '2025-09-23',
  '1447-5': '2025-10-23', '1447-6': '2025-11-22', '1447-7': '2025-12-21', '1447-8': '2026-01-20',
  '1447-9': '2026-02-19', '1447-10': '2026-03-21', '1447-11': '2026-04-19', '1447-12': '2026-05-18',
  '1448-1': '2026-06-16', '1448-2': '2026-07-16', '1448-3': '2026-08-14', '1448-4': '2026-09-13',
  '1448-5': '2026-10-12', '1448-6': '2026-11-11', '1448-7': '2026-12-10', '1448-8': '2027-01-09',
  '1448-9': '2027-02-08', '1448-10': '2027-03-10',
};

describe('Hijri date (Kalender Hijriah Indonesia, Kemenag)', () => {
  it('1 January 2027 is 23 Rajab 1448 H, as SIHAT shows', () => {
    expect(kemenagHijri(d('2027-01-01'))).toMatchObject({ year: 1448, month: 7, day: 23, official: true });
    expect(formatHijri(kemenagHijri(d('2027-01-01')))).toBe('23 Rajab 1448 AH');
    expect(formatHijriArabic(kemenagHijri(d('2027-01-01')))).toBe('٢٣ رجب ١٤٤٨ هـ');
  });

  it.each(Object.entries(OFFICIAL_STARTS))('%s H begins on %s', (key, iso) => {
    const [year, month] = key.split('-').map(Number);
    expect(kemenagHijri(d(iso))).toMatchObject({ year, month, day: 1 });
  });

  it('every month in the table has 29 or 30 days', () => {
    for (const lengths of Object.values(MONTH_LENGTHS)) {
      expect(lengths).toHaveLength(12);
      for (const n of lengths) expect([29, 30]).toContain(n);
    }
    expect(Number(Object.keys(MONTH_LENGTHS)[0])).toBe(FIRST_YEAR);
  });

  it('Ramadan 1447 began on 19 February 2026 in Indonesia, a day after Umm al-Qura', () => {
    expect(kemenagHijri(d('2026-02-19'))).toMatchObject({ year: 1447, month: 9, day: 1 });
    expect(ummAlQuraHijri(d('2026-02-19'))).toMatchObject({ year: 1447, month: 9, day: 2 });
  });

  it('months after Syawal 1448 are marked as calculated, not yet official', () => {
    expect(kemenagHijri(d('2027-03-10')).official).toBe(true);
    expect(kemenagHijri(d('2027-04-08'))).toMatchObject({ year: 1448, month: 11, day: 1, official: false });
  });

  it('outside the table, and for other methods, the Umm al-Qura calendar is used', () => {
    expect(kemenagHijri(d('2020-01-01'))).toBeNull();
    expect(hijriDate(d('2020-01-01'), 'kemenag')).toMatchObject({ calendar: 'umalqura', year: 1441 });
    expect(hijriDate(d('2027-01-01'), 'mwl')).toMatchObject({ calendar: 'umalqura', year: 1448, month: 7, day: 23 });
    expect(hijriDate(d('2027-01-01'))).toMatchObject({ calendar: 'kemenag' });
  });
});
