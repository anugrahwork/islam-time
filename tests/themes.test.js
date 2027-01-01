// WCAG 2.2 AA contrast for every theme: 4.5:1 for text, 3:1 for the focus
// outline, input borders and the countdown ring (non-text contrast).

import { describe, expect, it } from 'vitest';
import { PHASE_IDS } from '../src/services/sky';
import { THEMES, cssVarName, themeVariables } from '../src/services/themes';
import { blend, contrast, skySamples } from './helpers/contrast';

const TEXT = 4.5;
const NON_TEXT = 3;

// Everything that can sit behind a glass panel in the hero: every point of
// the gradient, the horizon glow at full strength, the sun, moon and stars.
function skyBackdrops(c) {
  const sky = skySamples(c);
  return [...sky, blend(c.glow, c.sky3), blend(c.glow, c.sky2), c.sunCore, c.moon, '#ffffff'];
}

const worst = (fg, backgrounds) => Math.min(...backgrounds.map((bg) => contrast(fg, bg)));

describe.each(PHASE_IDS)('%s theme', (phase) => {
  const c = THEMES[phase].colors;
  const glassOnSky = skyBackdrops(c).map((bg) => blend(c.glass, bg));
  const cards = [c.surface, c.surfaceAlt];

  it('text on cards (including the highlighted next prayer) is at least 4.5:1', () => {
    for (const bg of cards) {
      expect(contrast(c.ink, bg)).toBeGreaterThanOrEqual(TEXT);
      expect(contrast(c.inkMuted, bg)).toBeGreaterThanOrEqual(TEXT);
      expect(contrast(c.accent, bg)).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it('text on glass over any part of the sky is at least 4.5:1', () => {
    expect(worst(c.ink, glassOnSky)).toBeGreaterThanOrEqual(TEXT);
    expect(worst(c.inkMuted, glassOnSky)).toBeGreaterThanOrEqual(TEXT);
    expect(worst(c.accent, glassOnSky)).toBeGreaterThanOrEqual(TEXT);
  });

  it('footer text on the ground and button text on the accent are at least 4.5:1', () => {
    expect(contrast(c.ink, c.ground)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(c.inkMuted, c.ground)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(c.accentInk, c.accent)).toBeGreaterThanOrEqual(TEXT);
  });

  it('focus outline, input borders and countdown ring are at least 3:1', () => {
    for (const bg of [...cards, c.ground, ...glassOnSky]) {
      expect(contrast(c.focus, bg)).toBeGreaterThanOrEqual(NON_TEXT);
    }
    for (const bg of cards) expect(contrast(blend(c.control, bg), bg)).toBeGreaterThanOrEqual(NON_TEXT);
    expect(worst(c.ring, glassOnSky)).toBeGreaterThanOrEqual(NON_TEXT);
  });
});

describe('theme tokens', () => {
  it('every phase defines the same tokens', () => {
    const keys = Object.keys(THEMES.night.colors).sort();
    for (const phase of PHASE_IDS) expect(Object.keys(THEMES[phase].colors).sort()).toEqual(keys);
  });

  it('dark phases carry gold accents', () => {
    for (const phase of PHASE_IDS.filter((p) => THEMES[p].dark)) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(THEMES[phase].colors.accent.slice(i, i + 2), 16));
      expect(r).toBeGreaterThan(220);
      expect(g).toBeGreaterThan(180);
      expect(b).toBeLessThan(130);
    }
    expect(PHASE_IDS.filter((p) => THEMES[p].dark)).toEqual(['dawn', 'sunset', 'night']);
  });

  it('maps tokens to CSS custom properties', () => {
    expect(cssVarName('sky1')).toBe('--sky-1');
    expect(cssVarName('surfaceAlt')).toBe('--surface-alt');
    expect(cssVarName('inkMuted')).toBe('--ink-muted');
    expect(themeVariables('day')['--sky-1']).toBe(THEMES.day.colors.sky1);
  });
});
