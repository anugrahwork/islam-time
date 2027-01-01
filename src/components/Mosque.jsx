// src/components/Mosque.jsx
// The mosque on the horizon. Colours come from the phase: a dark
// silhouette with lit windows after dark, a white mosque with golden domes
// in daylight. Decorative only.

const WINDOW_XS = [430, 462, 494, 690, 722, 754];
const DRUM_WINDOW_XS = [540, 570, 600, 630, 660];

function Minaret({ x }) {
  return (
    <g className="fill-mosque stroke-mosque-edge" strokeWidth="2">
      <rect x={x} y="78" width="26" height="162" />
      <rect x={x - 8} y="118" width="42" height="8" rx="2" />
      <rect x={x - 5} y="66" width="36" height="12" rx="2" />
      <path d={`M${x - 3} 66 Q${x + 13} 30 ${x + 13} 14 Q${x + 13} 30 ${x + 29} 66 Z`} className="fill-mosque-dome" />
      <rect x={x + 9} y="92" width="8" height="16" rx="4" className="fill-windows" strokeWidth="0" />
      <rect x={x + 9} y="150" width="8" height="18" rx="4" className="fill-windows" strokeWidth="0" />
    </g>
  );
}

export default function Mosque() {
  return (
    <svg
      viewBox="0 0 1200 240"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
      className="block h-28 w-full sm:h-36 lg:h-44"
    >
      {/* Rolling land on both sides, in the colour of the ground below. */}
      <path
        className="fill-ground"
        d="M0 240V206c90-14 180-20 270-10s170 4 250-6l160 0c80 10 160 16 250 6s180-4 270 10V240Z"
      />

      <Minaret x={352} />
      <Minaret x={822} />

      {/* Prayer hall */}
      <g className="fill-mosque stroke-mosque-edge" strokeWidth="2">
        <rect x="404" y="164" width="392" height="76" />
        <rect x="508" y="128" width="184" height="40" />
      </g>

      {/* Side domes and the main dome */}
      <g className="fill-mosque-dome stroke-mosque-edge" strokeWidth="2">
        <path d="M418 166c0-34 22-52 52-58 30 6 52 24 52 58Z" />
        <path d="M678 166c0-34 22-52 52-58 30 6 52 24 52 58Z" />
        <path d="M502 130c0-52 44-78 98-100 54 22 98 48 98 100Z" />
      </g>

      {/* Finial with a crescent */}
      <g className="fill-mosque-dome stroke-mosque-edge" strokeWidth="1.5">
        <rect x="597" y="12" width="6" height="20" />
        <circle cx="600" cy="10" r="7" />
      </g>
      <circle cx="603" cy="8" r="6" className="fill-mosque" />

      {/* Door and windows: lit from inside after dark */}
      <g className="fill-windows">
        <path d="M580 240v-30c0-12 9-20 20-20s20 8 20 20v30Z" />
        {WINDOW_XS.map((x) => (
          <path key={x} d={`M${x} 222v-18c0-6 4-10 8-10s8 4 8 10v18Z`} />
        ))}
        {DRUM_WINDOW_XS.map((x) => (
          <path key={x} d={`M${x - 5} 160v-14c0-4 2-7 5-7s5 3 5 7v14Z`} />
        ))}
      </g>
    </svg>
  );
}
