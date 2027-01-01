import { describe, expect, it } from 'vitest';
import { calculateTimes } from '../src/services/prayerTimes';
import { PHASE_IDS, PHASE_LEAD_MINUTES, phaseBoundaries, skyPhaseAt } from '../src/services/sky';

const MIN = 60 * 1000;
// Kota Batam, 1 January 2027: Subuh 04:44, Terbit 06:02, Dzuhur 12:11,
// Ashar 15:35, Maghrib 18:12, Isya 19:26 (WIB).
const times = calculateTimes({ latitude: 1.12647, longitude: 104.05296 }, { year: 2027, month: 1, day: 1 }, { method: 'kemenag' });
const wib = (hhmm) => new Date(`2027-01-01T${hhmm}:00+07:00`);
const justBefore = (d) => new Date(d.getTime() - 1);

describe('sky phase selection', () => {
  it('has six phases', () => {
    expect(PHASE_IDS).toEqual(['dawn', 'sunrise', 'day', 'asr', 'sunset', 'night']);
    expect(PHASE_LEAD_MINUTES).toBe(60);
  });

  it.each([
    ['00:00', 'night'],
    ['03:43', 'night'],
    ['03:44', 'dawn'], // an hour before Fajr
    ['04:44', 'dawn'], // Fajr itself
    ['06:01', 'dawn'],
    ['06:02', 'sunrise'], // Sunrise
    ['07:01', 'sunrise'],
    ['07:02', 'day'], // an hour after Sunrise
    ['12:11', 'day'],
    ['15:34', 'day'],
    ['15:35', 'asr'], // Asr
    ['17:11', 'asr'],
    ['17:12', 'sunset'], // an hour before Maghrib
    ['18:12', 'sunset'],
    ['19:25', 'sunset'],
    ['19:26', 'night'], // Isha
    ['23:59', 'night'],
  ])('at %s WIB it is %s', (clock, phase) => {
    expect(skyPhaseAt(wib(clock), times)).toBe(phase);
  });

  it('switches exactly on each boundary, not a millisecond earlier', () => {
    const b = phaseBoundaries(times);
    const cases = [
      [b.dawn, 'night', 'dawn'],
      [b.sunrise, 'dawn', 'sunrise'],
      [b.day, 'sunrise', 'day'],
      [b.asr, 'day', 'asr'],
      [b.sunset, 'asr', 'sunset'],
      [b.night, 'sunset', 'night'],
    ];
    for (const [ms, before, after] of cases) {
      expect(skyPhaseAt(justBefore(new Date(ms)), times)).toBe(before);
      expect(skyPhaseAt(new Date(ms), times)).toBe(after);
    }
  });

  it('boundaries come from the prayer times', () => {
    const b = phaseBoundaries(times);
    expect(b.dawn).toBe(times.fajr.getTime() - 60 * MIN);
    expect(b.sunrise).toBe(times.sunrise.getTime());
    expect(b.day).toBe(times.sunrise.getTime() + 60 * MIN);
    expect(b.asr).toBe(times.asr.getTime());
    expect(b.sunset).toBe(times.maghrib.getTime() - 60 * MIN);
    expect(b.night).toBe(times.isha.getTime());
  });

  it('keeps phases in order when prayer times are close together', () => {
    // Short gaps (for example far from the equator in winter): the sunrise
    // glow ends by Dhuhr and sunset never starts before Asr.
    const squeezed = {
      fajr: wib('06:00'),
      sunrise: wib('07:30'),
      dhuhr: wib('08:00'),
      asr: wib('08:20'),
      maghrib: wib('08:50'),
      isha: wib('10:30'),
    };
    const b = phaseBoundaries(squeezed);
    expect(b.day).toBe(squeezed.dhuhr.getTime());
    expect(b.sunset).toBe(squeezed.asr.getTime());
    expect(skyPhaseAt(wib('07:59'), squeezed)).toBe('sunrise');
    expect(skyPhaseAt(wib('08:00'), squeezed)).toBe('day');
    expect(skyPhaseAt(wib('08:20'), squeezed)).toBe('sunset');
  });

  it('follows the times of the place, not a fixed clock', () => {
    // 1 Jan 2027, same WIB clock: Jakarta's Subuh is 04:19, Batam's 04:44.
    // At 03:30 the pre-dawn sky has begun in Jakarta but not yet in Batam.
    const jakarta = calculateTimes({ latitude: -6.17291, longitude: 106.8187 }, { year: 2027, month: 1, day: 1 }, { method: 'kemenag' });
    expect(skyPhaseAt(wib('03:30'), jakarta)).toBe('dawn');
    expect(skyPhaseAt(wib('03:30'), times)).toBe('night');
    // Jakarta's Isya is 19:29, Batam's 19:26.
    expect(skyPhaseAt(wib('19:27'), jakarta)).toBe('sunset');
    expect(skyPhaseAt(wib('19:27'), times)).toBe('night');
  });
});
