// src/components/CountdownRing.jsx
// The next prayer and a live countdown inside a ring that fills up from the
// last prayer time to the next one. The ring itself is decorative; the
// words and the timer carry the information.

const R = 92;
const CIRCUMFERENCE = 2 * Math.PI * R;

export default function CountdownRing({ prayer, clock, countdown, spokenWait, progress, tomorrow }) {
  const offset = CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, progress)));
  return (
    <div className="relative mx-auto aspect-square w-[min(76vw,18.5rem)]">
      <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="100" cy="100" r={R} fill="none" strokeWidth="7" className="stroke-progress-track" />
        <circle
          cx="100"
          cy="100"
          r={R}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          className="countdown-progress stroke-progress"
        />
      </svg>

      <div className="glass absolute inset-[9%] flex flex-col items-center justify-center rounded-full px-4 text-center shadow-lg">
        <p className="text-[0.7rem] font-semibold tracking-[0.18em] text-accent uppercase">
          {prayer.id === 'sunrise' ? 'Fajr ends at sunrise' : 'Next prayer'}
        </p>
        <p className="mt-1 text-3xl leading-tight font-bold text-ink sm:text-4xl">{prayer.name}</p>
        <p lang="ar" dir="rtl" aria-hidden="true" className="font-arabic text-xl leading-normal text-accent sm:text-2xl">
          {prayer.arabic}
        </p>
        <p
          role="timer"
          aria-label={`${spokenWait} left`}
          className="mt-1 text-[1.7rem] leading-none font-semibold text-ink tabular-nums sm:text-[2rem]"
        >
          {countdown}
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          at <span className="font-semibold text-ink tabular-nums">{clock}</span>
          {tomorrow ? ' tomorrow' : ''}
        </p>
      </div>
    </div>
  );
}
