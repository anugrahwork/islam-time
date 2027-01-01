// src/components/QiblaCard.jsx
// Qibla as a fixed bearing dial, north at the top. It does not read the
// phone's compass: docs/architecture.md explains why.

import { compassPoint, distanceToKaabaKm, qiblaBearing, turnFromNorth } from '../services/qibla';
import Card from './Card';
import { CompassIcon } from './Icons';

const C = 120;

function Dial({ bearing }) {
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);
  const labels = [
    ['N', 0],
    ['E', 90],
    ['S', 180],
    ['W', 270],
  ];
  return (
    <svg
      viewBox="0 0 240 240"
      role="img"
      aria-label={`Dial with north at the top and the Qibla arrow at ${bearing.toFixed(1)} degrees`}
      className="h-52 w-52 shrink-0 sm:h-56 sm:w-56"
    >
      <circle cx={C} cy={C} r="112" className="fill-surface-alt stroke-line" strokeWidth="2" />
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
      <circle cx={C} cy={C} r="7" className="fill-accent" />
    </svg>
  );
}

export default function QiblaCard({ place }) {
  const bearing = qiblaBearing(place);
  const turn = turnFromNorth(bearing);
  const km = Math.round(distanceToKaabaKm(place));
  return (
    <Card id="qibla" title="Qibla" icon={CompassIcon}>
      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <Dial bearing={bearing} />
        <div className="text-center sm:text-left">
          <p className="text-4xl font-bold text-ink tabular-nums">{bearing.toFixed(1)}°</p>
          <p className="text-ink-muted">from true north, {compassPoint(bearing)}</p>
          <p className="mt-3 text-ink">
            Face true north, then turn {Math.round(turn.degrees)}° to your {turn.direction}.
          </p>
          <p className="mt-1 text-sm text-ink-muted">{km.toLocaleString('en-US')} km to the Kaaba</p>
        </div>
      </div>
      <p className="mt-4 text-xs text-ink-muted">
        A fixed dial: it does not use your phone’s compass or motion sensors, so it needs no permission. Find true
        north with a compass app set to true north; magnetic north can be a few degrees off.
      </p>
    </Card>
  );
}
