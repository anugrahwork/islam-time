// src/components/SkyScene.jsx
// The hero: a sky gradient for the current phase with its stars, crescent
// moon, sun and horizon glow, and the mosque on the horizon. The colours
// are CSS custom properties (see styles/index.css); sizes and positions
// come from the phase's `art` in services/themes.js. Everything drawn here
// is decorative (aria-hidden); the content goes in `children`.

import { THEMES } from '../services/themes';
import Mosque from './Mosque';

// The same stars every time: a small seeded generator instead of Math.random.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STARS = (() => {
  const rand = seeded(1448);
  return Array.from({ length: 90 }, (_, i) => ({
    id: i,
    x: rand() * 1000,
    y: rand() * 520,
    r: 0.6 + rand() * 1.5,
    twinkle: rand() < 0.45,
    delay: `${(rand() * 4.5).toFixed(2)}s`,
  }));
})();

export default function SkyScene({ phase, children }) {
  const art = (THEMES[phase] ?? THEMES.night).art;
  return (
    <div className="sky relative isolate overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <svg
          viewBox="0 0 1000 600"
          preserveAspectRatio="xMidYMid slice"
          className="sky-body absolute inset-0 h-full w-full"
          style={{ opacity: art.stars }}
          focusable="false"
        >
          {STARS.map((s) => (
            <circle
              key={s.id}
              cx={s.x}
              cy={s.y}
              r={s.r}
              fill="#ffffff"
              className={s.twinkle ? 'twinkle' : undefined}
              style={s.twinkle ? { animationDelay: s.delay } : undefined}
            />
          ))}
        </svg>

        <svg
          viewBox="0 0 100 100"
          className="sky-body sky-x absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 sm:h-20 sm:w-20"
          style={{ '--x': `${art.moonX}%`, top: `${art.moonY}%`, opacity: art.moon }}
          focusable="false"
        >
          <defs>
            <mask id="crescent-cut">
              <rect width="100" height="100" fill="#ffffff" />
              <circle cx="64" cy="40" r="34" fill="#000000" />
            </mask>
          </defs>
          <circle cx="50" cy="50" r="36" className="fill-moon" mask="url(#crescent-cut)" />
        </svg>

        <div
          className="sun sky-body sky-x absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            '--x': `${art.sunX}%`,
            top: `${art.sunY}%`,
            width: `${art.sunSize}px`,
            height: `${art.sunSize}px`,
            opacity: art.sun,
          }}
        />

        <div className="sky-glow absolute inset-x-0 bottom-0 h-3/5" />
      </div>

      {children}

      <Mosque />
    </div>
  );
}
