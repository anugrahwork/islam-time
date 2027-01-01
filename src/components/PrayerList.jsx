// src/components/PrayerList.jsx
// Today's six times at the place. The next one is highlighted with a
// border, a tinted row and a visible "Next" label, so it does not rely on
// colour alone, and screen readers hear "Next" with it.

import { PRAYERS } from '../services/prayerTimes';
import { formatClock } from '../services/time';

export default function PrayerList({ times, timeZone, nextId, nextIsToday }) {
  return (
    <ol className="mt-4 space-y-2">
      {PRAYERS.map((p) => {
        const isNext = nextIsToday && p.id === nextId;
        return (
          <li
            key={p.id}
            data-prayer={p.id}
            data-next={isNext ? 'true' : undefined}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 sm:px-4 ${
              isNext ? 'border-accent bg-surface-alt' : 'border-transparent'
            }`}
          >
            <span className="min-w-0 flex-1 font-semibold text-ink">
              {p.name}
              {isNext && (
                <span className="ml-2 inline-block rounded-full border border-accent px-2 py-0.5 align-middle text-[0.7rem] font-semibold tracking-wide text-accent uppercase">
                  Next
                </span>
              )}
            </span>
            <span lang="ar" dir="rtl" aria-hidden="true" className="font-arabic text-lg text-ink-muted">
              {p.arabic}
            </span>
            <span className="w-14 text-right text-lg font-semibold text-ink tabular-nums">
              {formatClock(times[p.id], timeZone)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
