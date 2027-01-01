// src/services/sky.js
//
// The sky phase that drives the whole look of the app. Phases follow the
// day's prayer times at the place, so the colours change with the real sky:
//
//   night    from Isha until an hour before Fajr
//   dawn     from an hour before Fajr until Sunrise (pre-dawn indigo and pink)
//   sunrise  from Sunrise for an hour (warm glow), ending at Dhuhr at the latest
//   day      until Asr (bright midday sky)
//   asr      from Asr until an hour before Maghrib (warm late afternoon)
//   sunset   from an hour before Maghrib until Isha (orange and purple)
//
// Each boundary belongs to the phase it starts: at exactly Sunrise it is
// already "sunrise".

const MINUTE_MS = 60 * 1000;

export const PHASE_IDS = Object.freeze(['dawn', 'sunrise', 'day', 'asr', 'sunset', 'night']);

export const PHASE_LABELS = Object.freeze({
  dawn: 'Pre-dawn',
  sunrise: 'Sunrise',
  day: 'Midday',
  asr: 'Afternoon',
  sunset: 'Sunset',
  night: 'Night',
});

// How far a phase reaches past (or ahead of) its prayer time.
export const PHASE_LEAD_MINUTES = 60;

export function isPhase(id) {
  return PHASE_IDS.includes(id);
}

const t = (date) => (date instanceof Date ? date.getTime() : NaN);

// Start of each phase on the day of `times`, as epoch milliseconds.
export function phaseBoundaries(times) {
  const lead = PHASE_LEAD_MINUTES * MINUTE_MS;
  return {
    dawn: t(times.fajr) - lead,
    sunrise: t(times.sunrise),
    day: Math.min(t(times.sunrise) + lead, t(times.dhuhr)),
    asr: t(times.asr),
    sunset: Math.max(t(times.maghrib) - lead, t(times.asr)),
    night: t(times.isha),
  };
}

// The phase at `now`, given the times of the place's current calendar day.
export function skyPhaseAt(now, times) {
  const b = phaseBoundaries(times);
  const ms = now.getTime();
  // Latest boundary first. A missing (NaN) boundary is never reached.
  if (ms >= b.night) return 'night';
  if (ms >= b.sunset) return 'sunset';
  if (ms >= b.asr) return 'asr';
  if (ms >= b.day) return 'day';
  if (ms >= b.sunrise) return 'sunrise';
  if (ms >= b.dawn) return 'dawn';
  return 'night';
}
