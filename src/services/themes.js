// src/services/themes.js
//
// One palette per sky phase. These values are the only place the colours
// live: App writes them to CSS custom properties on <html>, and
// tests/themes.test.js checks every text/background pair against WCAG AA.
//
//   sky1..sky3  the hero's sky gradient, top to horizon
//   glass       see-through panels on the sky (countdown disc, chips)
//   surface     cards below the horizon; surfaceAlt marks the next prayer
//   ground      page background below the horizon and the mosque's base
//   ink         body text; inkMuted secondary text; accent links, labels
//   accentInk   text on an accent-filled button
//   control     borders of inputs and buttons
//   ring        countdown progress; focus the keyboard focus outline
//   mosque*     the silhouette; windows glow gold after dark
//   sun*/moon   sky art; stars/moon/sun opacity and positions in `art`

export const THEMES = Object.freeze({
  dawn: {
    dark: true,
    colors: {
      sky1: '#15154a', sky2: '#4a3a8c', sky3: '#de8aa6',
      glow: 'rgba(255, 170, 200, 0.55)',
      ground: '#141033', surface: '#1d1847', surfaceAlt: '#2a2260',
      glass: 'rgba(20, 16, 56, 0.72)', border: 'rgba(230, 200, 255, 0.22)', control: 'rgba(212, 201, 240, 0.75)',
      ink: '#f7f2ff', inkMuted: '#d4c9f0', accent: '#f6c96e', accentInk: '#1f1400',
      ring: '#f6c96e', ringTrack: 'rgba(255, 255, 255, 0.16)', focus: '#ffd98a',
      mosque: '#141033', mosqueDome: '#1a1540', mosqueEdge: '#141033', windows: '#f6c877',
      sunCore: '#ffe2b8', sunHalo: 'rgba(255, 190, 150, 0)', moon: '#fbeecb',
    },
    art: { stars: 0.55, moon: 0.75, moonX: 76, moonY: 20, sun: 0, sunX: 70, sunY: 96, sunSize: 90 },
  },
  sunrise: {
    dark: false,
    colors: {
      sky1: '#6f8fd0', sky2: '#f2a47a', sky3: '#ffd89c',
      glow: 'rgba(255, 214, 140, 0.75)',
      ground: '#fdf1e2', surface: '#fffaf3', surfaceAlt: '#fde6cc',
      glass: 'rgba(255, 248, 238, 0.82)', border: 'rgba(120, 70, 30, 0.2)', control: 'rgba(107, 74, 51, 0.75)',
      ink: '#3a2212', inkMuted: '#6b4a33', accent: '#a4401a', accentInk: '#ffffff',
      ring: '#b4471d', ringTrack: 'rgba(120, 70, 30, 0.18)', focus: '#8a2f0e',
      mosque: '#fff4e4', mosqueDome: '#f6d7a8', mosqueEdge: '#d9a97a', windows: '#e6b27c',
      sunCore: '#fff1c9', sunHalo: 'rgba(255, 196, 110, 0.55)', moon: '#fbeecb',
    },
    art: { stars: 0, moon: 0, moonX: 80, moonY: 12, sun: 1, sunX: 78, sunY: 76, sunSize: 110 },
  },
  day: {
    dark: false,
    colors: {
      sky1: '#1c6cc4', sky2: '#5aa8e8', sky3: '#c4e6fb',
      glow: 'rgba(255, 255, 255, 0.45)',
      ground: '#eef5fc', surface: '#ffffff', surfaceAlt: '#e3f0fd',
      glass: 'rgba(255, 255, 255, 0.84)', border: 'rgba(20, 60, 110, 0.16)', control: 'rgba(59, 88, 120, 0.75)',
      ink: '#0d2744', inkMuted: '#3b5878', accent: '#0a58a8', accentInk: '#ffffff',
      ring: '#0a63bd', ringTrack: 'rgba(13, 39, 68, 0.14)', focus: '#0a4f96',
      mosque: '#f7fbff', mosqueDome: '#e9c66f', mosqueEdge: '#a9c3dd', windows: '#bcd2e8',
      sunCore: '#fffbe8', sunHalo: 'rgba(255, 246, 200, 0.6)', moon: '#fbeecb',
    },
    art: { stars: 0, moon: 0, moonX: 80, moonY: 12, sun: 1, sunX: 78, sunY: 16, sunSize: 96 },
  },
  asr: {
    dark: false,
    colors: {
      sky1: '#4f80b8', sky2: '#e6b065', sky3: '#f8dcaa',
      glow: 'rgba(255, 196, 110, 0.6)',
      ground: '#fbf2e2', surface: '#fffbf4', surfaceAlt: '#f8e7c6',
      glass: 'rgba(255, 250, 240, 0.84)', border: 'rgba(110, 70, 20, 0.2)', control: 'rgba(98, 74, 40, 0.75)',
      ink: '#36260e', inkMuted: '#624a28', accent: '#8a4600', accentInk: '#ffffff',
      ring: '#a15a06', ringTrack: 'rgba(110, 70, 20, 0.16)', focus: '#7a3c00',
      mosque: '#fbf0dc', mosqueDome: '#e3b96a', mosqueEdge: '#c9a06a', windows: '#d9b47c',
      sunCore: '#fff0c4', sunHalo: 'rgba(255, 200, 110, 0.55)', moon: '#fbeecb',
    },
    art: { stars: 0, moon: 0, moonX: 80, moonY: 12, sun: 1, sunX: 22, sunY: 40, sunSize: 104 },
  },
  sunset: {
    dark: true,
    colors: {
      sky1: '#25124a', sky2: '#9a3b7a', sky3: '#f5874a',
      glow: 'rgba(255, 150, 80, 0.6)',
      ground: '#1a0c2b', surface: '#241339', surfaceAlt: '#331b4f',
      glass: 'rgba(26, 12, 43, 0.72)', border: 'rgba(255, 200, 220, 0.2)', control: 'rgba(240, 211, 198, 0.75)',
      ink: '#fff3ea', inkMuted: '#f0d3c6', accent: '#ffc86b', accentInk: '#2a1400',
      ring: '#ffc86b', ringTrack: 'rgba(255, 255, 255, 0.16)', focus: '#ffd98a',
      mosque: '#1a0c2b', mosqueDome: '#211033', mosqueEdge: '#1a0c2b', windows: '#ffc66b',
      sunCore: '#ffd07a', sunHalo: 'rgba(255, 120, 60, 0.55)', moon: '#fbeecb',
    },
    art: { stars: 0.18, moon: 0, moonX: 80, moonY: 16, sun: 1, sunX: 26, sunY: 80, sunSize: 150 },
  },
  night: {
    dark: true,
    colors: {
      sky1: '#030712', sky2: '#0b1a3a', sky3: '#1b2d5c',
      glow: 'rgba(110, 140, 230, 0.28)',
      ground: '#050b1d', surface: '#0d1733', surfaceAlt: '#15224a',
      glass: 'rgba(6, 12, 32, 0.72)', border: 'rgba(170, 190, 255, 0.18)', control: 'rgba(184, 195, 230, 0.75)',
      ink: '#f1f4ff', inkMuted: '#b8c3e6', accent: '#f0c766', accentInk: '#1a1300',
      ring: '#f0c766', ringTrack: 'rgba(255, 255, 255, 0.14)', focus: '#ffd97a',
      mosque: '#050b1d', mosqueDome: '#081129', mosqueEdge: '#050b1d', windows: '#f1c96b',
      sunCore: '#ffe9b0', sunHalo: 'rgba(255, 200, 120, 0)', moon: '#fbeecb',
    },
    art: { stars: 1, moon: 1, moonX: 22, moonY: 16, sun: 0, sunX: 30, sunY: 96, sunSize: 90 },
  },
});

// camelCase token -> CSS custom property: surfaceAlt -> --surface-alt, sky1 -> --sky-1
export function cssVarName(token) {
  return `--${token.replace(/([A-Z])/g, '-$1').replace(/([a-z])(\d)/g, '$1-$2').toLowerCase()}`;
}

// { '--sky-1': '#15154a', ... } for a phase.
export function themeVariables(phase) {
  const theme = THEMES[phase] ?? THEMES.night;
  return Object.fromEntries(Object.entries(theme.colors).map(([k, v]) => [cssVarName(k), v]));
}

// Writes a phase's palette to <html> (CSSOM, so the CSP needs no
// 'unsafe-inline') and tells the browser chrome the top sky colour.
export function applyTheme(phase, root = globalThis.document?.documentElement) {
  if (!root) return;
  const theme = THEMES[phase] ?? THEMES.night;
  for (const [name, value] of Object.entries(themeVariables(phase))) root.style.setProperty(name, value);
  root.dataset.phase = phase;
  root.style.colorScheme = theme.dark ? 'dark' : 'light';
  const meta = globalThis.document?.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.colors.sky1);
}
