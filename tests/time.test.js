import { describe, expect, it } from 'vitest';
import { addDays, dateKey, formatClock, formatLongDate, utcOffsetMinutes, zoneLabel, zonedDate } from '../src/services/time';

describe('dates and clocks at a place', () => {
  it('uses the place’s calendar date, not the device’s', () => {
    const instant = new Date('2027-01-01T18:30:00Z'); // 01:30 on 2 Jan in Batam
    expect(zonedDate(instant, 'Asia/Jakarta')).toEqual({ year: 2027, month: 1, day: 2 });
    expect(zonedDate(instant, 'America/New_York')).toEqual({ year: 2027, month: 1, day: 1 });
  });

  it('formats a 24-hour clock at the place', () => {
    const instant = new Date('2027-01-01T08:35:00Z');
    expect(formatClock(instant, 'Asia/Jakarta')).toBe('15:35');
    expect(formatClock(instant, 'Asia/Makassar')).toBe('16:35');
    expect(formatClock(instant, 'Asia/Jayapura')).toBe('17:35');
    expect(formatClock(new Date('2027-01-01T17:00:00Z'), 'Asia/Jakarta')).toBe('00:00');
    expect(formatClock(new Date(NaN), 'Asia/Jakarta')).toBe('--:--');
  });

  it('names Indonesian zones', () => {
    const instant = new Date('2027-01-01T00:00:00Z');
    expect(zoneLabel(instant, 'Asia/Jakarta')).toBe('WIB (UTC+7)');
    expect(zoneLabel(instant, 'Asia/Makassar')).toBe('WITA (UTC+8)');
    expect(zoneLabel(instant, 'Asia/Jayapura')).toBe('WIT (UTC+9)');
    expect(zoneLabel(instant, 'Asia/Kolkata')).toBe('UTC+5:30');
    expect(zoneLabel(instant, 'UTC')).toBe('UTC');
    expect(utcOffsetMinutes(instant, 'America/New_York')).toBe(-300);
  });

  it('does calendar arithmetic across months and years', () => {
    expect(addDays({ year: 2027, month: 1, day: 31 }, 1)).toEqual({ year: 2027, month: 2, day: 1 });
    expect(addDays({ year: 2027, month: 1, day: 1 }, -1)).toEqual({ year: 2026, month: 12, day: 31 });
    expect(addDays({ year: 2028, month: 2, day: 28 }, 1)).toEqual({ year: 2028, month: 2, day: 29 });
    expect(dateKey({ year: 2027, month: 3, day: 5 })).toBe('2027-03-05');
    expect(formatLongDate({ year: 2027, month: 1, day: 1 })).toMatch(/Friday,? 1 January 2027/);
  });
});
