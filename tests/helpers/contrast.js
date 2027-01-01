// WCAG 2.x contrast helpers for the theme tests.

export function parseColor(value) {
  const v = value.trim();
  if (v.startsWith('#')) {
    const h = v.slice(1);
    return { rgb: [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), a: 1 };
  }
  const m = /^rgba?\(([^)]+)\)$/.exec(v);
  if (!m) throw new Error(`Unsupported colour: ${value}`);
  const parts = m[1].split(',').map((p) => Number(p.trim()));
  return { rgb: parts.slice(0, 3), a: parts.length > 3 ? parts[3] : 1 };
}

const toHex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

// Source-over compositing in sRGB, as browsers paint it.
export function blend(top, bottom) {
  const t = parseColor(top);
  const b = parseColor(bottom);
  if (b.a !== 1) throw new Error(`Bottom colour must be opaque: ${bottom}`);
  return toHex(t.rgb.map((c, i) => c * t.a + b.rgb[i] * (1 - t.a)));
}

export function mix(a, b, t) {
  const x = parseColor(a).rgb;
  const y = parseColor(b).rgb;
  return toHex(x.map((c, i) => c + (y[i] - c) * t));
}

function luminance(color) {
  const [r, g, b] = parseColor(color).rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Points along the hero gradient: sky1 at 0%, sky2 at 55%, sky3 at 100%
// (the stops used in src/styles/index.css).
export function skySamples({ sky1, sky2, sky3 }, steps = 20) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    out.push(t <= 0.55 ? mix(sky1, sky2, t / 0.55) : mix(sky2, sky3, (t - 0.55) / 0.45));
  }
  return out;
}
