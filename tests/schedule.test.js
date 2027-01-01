import { describe, expect, it } from 'vitest';
import { calculateTimes } from '../src/services/prayerTimes';
import {
  durationWords,
  formatCountdown,
  nextEvent,
  previousEvent,
  progressBetween,
  secondsUntil,
} from '../src/services/schedule';
import { addDays } from '../src/services/time';

// Kota Batam, 1 January 2027 (WIB, UTC+7). Official Kemenag times:
// Subuh 04:44, Terbit 06:02, Dzuhur 12:11, Ashar 15:35, Maghrib 18:12, Isya 19:26.
const batam = { latitude: 1.12647, longitude: 104.05296 };
const day = { year: 2027, month: 1, day: 1 };
const today = calculateTimes(batam, day, { method: 'kemenag' });
const yesterday = calculateTimes(batam, addDays(day, -1), { method: 'kemenag' });
const tomorrow = calculateTimes(batam, addDays(day, 1), { method: 'kemenag' });
const wib = (hhmmss, date = '2027-01-01') => new Date(`${date}T${hhmmss}+07:00`);

describe('next and previous prayer', () => {
  it.each([
    ['00:30:00', 'fajr', 'today', 'isha', 'yesterday'],
    ['04:43:59', 'fajr', 'today', 'isha', 'yesterday'],
    ['04:44:00', 'sunrise', 'today', 'fajr', 'today'],
    ['06:01:59', 'sunrise', 'today', 'fajr', 'today'],
    ['06:02:00', 'dhuhr', 'today', 'sunrise', 'today'],
    ['12:11:00', 'asr', 'today', 'dhuhr', 'today'],
    ['15:34:59', 'asr', 'today', 'dhuhr', 'today'],
    ['15:35:00', 'maghrib', 'today', 'asr', 'today'],
    ['18:12:00', 'isha', 'today', 'maghrib', 'today'],
    ['19:25:59', 'isha', 'today', 'maghrib', 'today'],
    ['19:26:00', 'fajr', 'tomorrow', 'isha', 'today'],
    ['23:59:59', 'fajr', 'tomorrow', 'isha', 'today'],
  ])('at %s WIB the next is %s (%s) and the last was %s (%s)', (clock, nextId, nextDay, prevId, prevDay) => {
    const now = wib(clock);
    const next = nextEvent(now, today, tomorrow);
    const prev = previousEvent(now, today, yesterday);
    expect(next).toMatchObject({ id: nextId, day: nextDay });
    expect(prev).toMatchObject({ id: prevId, day: prevDay });
    expect(next.time.getTime()).toBeGreaterThan(now.getTime());
    expect(prev.time.getTime()).toBeLessThanOrEqual(now.getTime());
  });

  it("after Isha the countdown runs to tomorrow's Fajr", () => {
    const next = nextEvent(wib('21:00:00'), today, tomorrow);
    expect(next.time).toEqual(tomorrow.fajr);
    expect(secondsUntil(wib('21:00:00'), next.time)).toBe((7 * 60 + 44) * 60 + 60); // 04:45 on 2 Jan
  });
});

describe('countdown', () => {
  it('formats hours, minutes and seconds', () => {
    expect(formatCountdown(0)).toBe('00:00:00');
    expect(formatCountdown(59)).toBe('00:00:59');
    expect(formatCountdown(8045)).toBe('02:14:05');
    expect(formatCountdown(10 * 3600)).toBe('10:00:00');
    expect(formatCountdown(-5)).toBe('00:00:00');
  });

  it('rounds the remaining time up to whole seconds', () => {
    const asr = today.asr;
    expect(secondsUntil(new Date(asr.getTime() - 1000), asr)).toBe(1);
    expect(secondsUntil(new Date(asr.getTime() - 400), asr)).toBe(1);
    expect(secondsUntil(asr, asr)).toBe(0);
    expect(secondsUntil(new Date(asr.getTime() + 5000), asr)).toBe(0);
  });

  it('counts down live, one second per tick', () => {
    const start = wib('15:00:00');
    const shown = [0, 1, 2, 3].map((s) => formatCountdown(secondsUntil(new Date(start.getTime() + s * 1000), today.asr)));
    expect(shown).toEqual(['00:35:00', '00:34:59', '00:34:58', '00:34:57']);
  });

  it('shows dashes instead of NaN when a time cannot be calculated', () => {
    const invalid = new Date(NaN);
    expect(secondsUntil(wib('12:00:00'), invalid)).toBeNaN();
    expect(formatCountdown(secondsUntil(wib('12:00:00'), invalid))).toBe('--:--:--');
    expect(durationWords(NaN)).toBe('unknown time');
    expect(progressBetween(wib('12:00:00'), invalid, today.asr)).toBe(0);
  });

  it('describes the wait in words for screen readers', () => {
    expect(durationWords(30)).toBe('less than a minute');
    expect(durationWords(60)).toBe('1 minute');
    expect(durationWords(8045)).toBe('2 hours 14 minutes');
    expect(durationWords(3600)).toBe('1 hour');
  });

  it('ring progress runs from the last time to the next', () => {
    const dhuhr = today.dhuhr;
    const asr = today.asr;
    expect(progressBetween(dhuhr, dhuhr, asr)).toBe(0);
    expect(progressBetween(asr, dhuhr, asr)).toBe(1);
    expect(progressBetween(new Date((dhuhr.getTime() + asr.getTime()) / 2), dhuhr, asr)).toBeCloseTo(0.5, 5);
    expect(progressBetween(new Date(asr.getTime() + 1), dhuhr, asr)).toBe(1);
    expect(progressBetween(dhuhr, asr, asr)).toBe(0);
  });
});
