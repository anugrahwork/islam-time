// src/services/schedule.js
//
// Which time comes next, which one just passed, and how long is left.
// A time counts as "passed" from its exact minute on: at 15:35:00 with Asr
// at 15:35, Asr has begun and Maghrib is next.

import { PRAYER_IDS } from './prayerTimes';

const isValidDate = (d) => d instanceof Date && !Number.isNaN(d.getTime());

// { id, time, day: 'today' | 'tomorrow' }. After Isha, it is tomorrow's Fajr.
export function nextEvent(now, today, tomorrow) {
  for (const id of PRAYER_IDS) {
    const time = today[id];
    if (isValidDate(time) && time.getTime() > now.getTime()) return { id, time, day: 'today' };
  }
  return { id: 'fajr', time: tomorrow.fajr, day: 'tomorrow' };
}

// { id, time, day: 'today' | 'yesterday' }. Before Fajr, it is last night's Isha.
export function previousEvent(now, today, yesterday) {
  for (let i = PRAYER_IDS.length - 1; i >= 0; i--) {
    const id = PRAYER_IDS[i];
    const time = today[id];
    if (isValidDate(time) && time.getTime() <= now.getTime()) return { id, time, day: 'today' };
  }
  return { id: 'isha', time: yesterday.isha, day: 'yesterday' };
}

// Whole seconds left, rounded up, so the display never reads 00:00:00
// before the time has come.
export function secondsUntil(now, target) {
  if (!isValidDate(target)) return NaN;
  return Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 1000));
}

// 8045 -> "02:14:05"; no usable time -> "--:--:--"
export function formatCountdown(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) return '--:--:--';
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

// 8045 -> "2 hours 14 minutes", for screen readers. Minute precision.
export function durationWords(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) return 'unknown time';
  const minutesTotal = Math.floor(Math.max(0, totalSeconds) / 60);
  if (minutesTotal < 1) return 'less than a minute';
  const hours = Math.floor(minutesTotal / 60);
  const minutes = minutesTotal % 60;
  const parts = [];
  if (hours) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`);
  if (minutes) parts.push(`${minutes} minute${minutes === 1 ? '' : 's'}`);
  return parts.join(' ');
}

// Share of the wait that is over, 0..1, for the countdown ring.
export function progressBetween(now, start, end) {
  if (!isValidDate(start) || !isValidDate(end)) return 0;
  const span = end.getTime() - start.getTime();
  if (!(span > 0)) return 0;
  return Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / span));
}
