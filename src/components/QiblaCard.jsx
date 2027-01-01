// src/components/QiblaCard.jsx
// Qibla as a bearing dial plus a live phone compass: the dial rotates with
// the phone so the Kaaba marker points the way, corrected from magnetic to
// true north with the WMM2025 model. The compass starts only when the
// button is tapped (iOS asks for permission then, never on page load).

import { useEffect, useRef, useState } from 'react';
import { compassPoint, distanceToKaabaKm, qiblaBearing, turnFromNorth } from '../services/qibla';
import {
  COMPASS_ACTIVE,
  COMPASS_DENIED,
  COMPASS_IDLE,
  COMPASS_REQUESTING,
  COMPASS_UNAVAILABLE,
  COMPASS_UNSUPPORTED,
  startCompass,
} from '../services/compass';
import Card from './Card';
import { CompassIcon } from './Icons';

const C = 120;

function Dial({ bearing, heading }) {
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);
  const labels = [
    ['N', 0],
    ['E', 90],
    ['S', 180],
    ['W', 270],
  ];
  const live = typeof heading === 'number';
  const rotation = live ? -heading : 0;
  const a11y = live
    ? `Compass dial: the phone is facing ${heading.toFixed(0)} degrees true north and the Qibla arrow points ${((bearing - heading + 540) % 360) - 180 >= 0 ? 'right' : 'left'} of the phone's direction`
    : `Dial with north at the top and the Qibla arrow at ${bearing.toFixed(1)} degrees`;
  return (
    <svg
      viewBox="0 0 240 240"
      role="img"
      aria-label={a11y}
      data-qibla-dial="true"
      data-heading={live ? heading.toFixed(1) : undefined}
      data-live={live ? 'true' : undefined}
      className="h-52 w-52 shrink-0 sm:h-56 sm:w-56"
    >
      <circle cx={C} cy={C} r="112" className="fill-surface-alt stroke-line" strokeWidth="2" />
      <g transform={`rotate(${rotation} ${C} ${C})`}>
        {ticks.map((deg) => {
          const long = deg % 30 === 0;
          return (
            <line
              key={deg}
              x1={C}
              y1={long ? 14 : 16}
              x2={C}
              y2={long ? 28 : 22}
              strokeWidth={long ? 2.5 : 1.5}
              className={deg === 0 ? 'stroke-accent' : 'stroke-ink-muted'}
              transform={`rotate(${deg} ${C} ${C})`}
            />
          );
        })}
        {labels.map(([text, deg]) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <text
              key={text}
              x={C + Math.sin(rad) * 76}
              y={C - Math.cos(rad) * 76}
              textAnchor="middle"
              dominantBaseline="central"
              className={`text-[15px] font-bold ${text === 'N' ? 'fill-accent' : 'fill-ink-muted'}`}
            >
              {text}
            </text>
          );
        })}
        <g transform={`rotate(${bearing} ${C} ${C})`}>
          <line x1={C} y1={C} x2={C} y2="46" strokeWidth="5" strokeLinecap="round" className="stroke-accent" />
          <path d={`M${C} 30 L${C - 10} 50 L${C + 10} 50 Z`} className="fill-accent" />
          {/* The Kaaba at the tip */}
          <rect x={C - 9} y="8" width="18" height="18" rx="2" className="fill-ink" />
          <rect x={C - 9} y="12" width="18" height="3.5" className="fill-accent" />
        </g>
      </g>
      <circle cx={C} cy={C} r="7" className="fill-accent" />
    </svg>
  );
}

export default function QiblaCard({ place }) {
  const bearing = qiblaBearing(place);
  const turn = turnFromNorth(bearing);
  const km = Math.round(distanceToKaabaKm(place));
  const [status, setStatus] = useState(COMPASS_IDLE);
  const [reading, setReading] = useState(null); // { heading, source }
  const compassRef = useRef(null);
  const heading = reading?.heading;

  useEffect(() => () => compassRef.current?.stop(), []);

  const start = () => {
    compassRef.current?.stop();
    setReading(null);
    setStatus(COMPASS_REQUESTING);
    compassRef.current = startCompass({
      place,
      onHeading: setReading,
      onStatus: setStatus,
    });
  };

  const stop = () => {
    compassRef.current?.stop();
    compassRef.current = null;
    setReading(null);
    setStatus(COMPASS_IDLE);
  };

  const live = status === COMPASS_ACTIVE && typeof heading === 'number';
  const delta = live ? ((bearing - heading + 540) % 360) - 180 : null;
  const facing = live && Math.abs(delta) <= 3;
  const stateText = (() => {
    if (status === COMPASS_REQUESTING) return 'Waiting for the compass…';
    if (status === COMPASS_DENIED)
      return 'The compass permission was denied. Use the dial with a separate compass app, or allow the compass in your browser’s settings and try again.';
    if (status === COMPASS_UNAVAILABLE)
      return 'The phone’s compass is not answering. Keep the phone flat, away from metal, and try again; the dial above stays fixed meanwhile.';
    if (status === COMPASS_UNSUPPORTED)
      return 'This device has no compass sensor, so the dial stays fixed. Use a separate compass app set to true north.';
    return null;
  })();

  return (
    <Card id="qibla" title="Qibla" icon={CompassIcon}>
      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <Dial bearing={bearing} heading={heading} />
        <div className="text-center sm:text-left">
          <p className="text-4xl font-bold text-ink tabular-nums">{bearing.toFixed(1)}°</p>
          <p className="text-ink-muted">from true north, {compassPoint(bearing)}</p>
          {live ? (
            <>
              <p className="mt-3 text-ink" role="status">
                {facing
                  ? 'You are facing the Qibla.'
                  : `Turn ${Math.abs(delta).toFixed(0)}° to your ${delta < 0 ? 'left' : 'right'}.`}
              </p>
              <p className="mt-1 text-sm text-ink-muted tabular-nums">
                Phone heading {heading.toFixed(0)}° true north
                {reading.source === 'corrected' ? ' (magnetic north corrected)' : ''}
              </p>
            </>
          ) : (
            <p className="mt-3 text-ink">
              Face true north, then turn {Math.round(turn.degrees)}° to your {turn.direction}.
            </p>
          )}
          <p className="mt-1 text-sm text-ink-muted">{km.toLocaleString('en-US')} km to the Kaaba</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!live ? (
          <button
            type="button"
            onClick={start}
            className="min-h-11 rounded-xl bg-accent px-4 py-2 font-semibold text-accent-ink hover:brightness-105"
          >
            {status === COMPASS_REQUESTING ? 'Starting compass…' : 'Use phone compass'}
          </button>
        ) : (
          <button
            type="button"
            onClick={stop}
            className="min-h-11 rounded-xl border border-control px-4 py-2 font-semibold text-ink hover:bg-surface-alt"
          >
            Stop compass
          </button>
        )}
        {stateText && (
          <p role="status" data-status={status} className="min-w-0 flex-1 text-xs text-ink-muted">
            {stateText}
          </p>
        )}
      </div>
    </Card>
  );
}