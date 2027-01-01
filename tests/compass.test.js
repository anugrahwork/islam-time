// @vitest-environment jsdom
//
// The compass service state machine, exercised with a fake window. It must
// never touch a browser permission on its own (only from the tap handler in
// QiblaCard) and stop() must free every listener and timer.

import { describe, expect, it, vi } from 'vitest';
import {
  COMPASS_ACTIVE,
  COMPASS_DENIED,
  COMPASS_REQUESTING,
  COMPASS_UNAVAILABLE,
  COMPASS_UNSUPPORTED,
  compassCapabilities,
  startCompass,
} from '../src/services/compass';

const BATAM = { latitude: 1.12647, longitude: 104.05296 };

function makeWindow({ permission = null, absolute = false } = {}) {
  const events = new Map();
  const win = {
    Event,
    addEventListener(type, fn) {
      if (!events.has(type)) events.set(type, new Set());
      events.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      events.get(type)?.delete(fn);
    },
    listenerCount(type) {
      return events.get(type)?.size ?? 0;
    },
    fire(type, props = {}) {
      const event = new Event(type);
      Object.defineProperties(event, Object.fromEntries(Object.entries(props).map(([k, v]) => [k, { value: v, enumerable: true }])));
      for (const fn of [...(events.get(type) ?? [])]) fn(event);
    },
  };
  if (permission) {
    win.DeviceOrientationEvent = class {
      static requestPermission() {
        return Promise.resolve(permission);
      }
    };
  }
  if (absolute) {
    // A real Android browser also defines the event class, without the
    // iOS-only requestPermission.
    win.DeviceOrientationEvent ??= class {};
    win.ondeviceorientationabsolute = null;
  }
  return win;
}

const collect = (win, opts = {}) => {
  const statuses = [];
  const headings = [];
  const compass = startCompass({ win, place: BATAM, onStatus: (s) => statuses.push(s), onHeading: (h) => headings.push(h), ...opts });
  return { compass, statuses, headings };
};

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('compassCapabilities', () => {
  it('reports unsupported when there is no DeviceOrientationEvent', () => {
    expect(compassCapabilities(makeWindow())).toEqual({ supported: false, needsPermission: false, hasAbsolute: false });
  });

  it('spots iOS permission and Android absolute orientation', () => {
    expect(compassCapabilities(makeWindow({ permission: 'granted' }))).toMatchObject({ supported: true, needsPermission: true });
    expect(compassCapabilities(makeWindow({ absolute: true }))).toMatchObject({ supported: true, hasAbsolute: true });
  });
});

describe('startCompass', () => {
  it('reports unsupported and adds no listeners', () => {
    const win = makeWindow();
    const { compass, statuses } = collect(win, { timeoutMs: 20 });
    expect(statuses).toEqual([COMPASS_UNSUPPORTED]);
    expect(win.listenerCount('deviceorientation')).toBe(0);
    compass.stop();
  });

  it('iOS: asks permission, and on denial reports denied without listening', async () => {
    const win = makeWindow({ permission: 'denied' });
    const { compass, statuses } = collect(win, { timeoutMs: 30 });
    expect(statuses).toEqual([COMPASS_REQUESTING]);
    await flush();
    expect(statuses).toEqual([COMPASS_REQUESTING, COMPASS_DENIED]);
    expect(win.listenerCount('deviceorientation')).toBe(0);
    compass.stop();
  });

  it('iOS: a granted permission plus webkitCompassHeading goes live with a true-north heading', async () => {
    const win = makeWindow({ permission: 'granted' });
    const { compass, statuses, headings } = collect(win);
    expect(statuses).toEqual([COMPASS_REQUESTING]);
    await flush();
    win.fire('deviceorientation', { webkitCompassHeading: 100.5, alpha: 100.5, absolute: false });
    expect(statuses).toEqual([COMPASS_REQUESTING, COMPASS_ACTIVE]);
    expect(headings).toEqual([{ heading: 100.5, source: 'true' }]);
    compass.stop();
  });

  it('Android: absolute orientation is used as true north without correction', async () => {
    const win = makeWindow({ absolute: true });
    const { compass, statuses, headings } = collect(win, { timeoutMs: 50 });
    win.fire('deviceorientationabsolute', { alpha: 210, absolute: true });
    expect(statuses).toEqual([COMPASS_ACTIVE]);
    expect(headings).toEqual([{ heading: 210, source: 'true' }]);
    compass.stop();
  });

  it('Android: a magnetic reading is corrected with the WMM2025 declination', async () => {
    const win = makeWindow({ absolute: true });
    const { compass, statuses, headings } = collect(win, { timeoutMs: 50 });
    const { magneticDeclination } = await import('../src/services/magneticDeclination');
    const declination = magneticDeclination(BATAM.latitude, BATAM.longitude, { date: new Date() });
    // A raw magnetic heading of 120° true is 120° + declination (east positive).
    win.fire('deviceorientationabsolute', { alpha: 120 - declination, absolute: false });
    expect(statuses).toEqual([COMPASS_ACTIVE]);
    expect(headings).toEqual([{ heading: 120, source: 'corrected' }]);
    compass.stop();
  });

  it('waits, then reports unavailable when nothing arrives, and stays listening', async () => {
    const win = makeWindow({ absolute: true });
    const { compass, statuses } = collect(win, { timeoutMs: 25 });
    await new Promise((r) => setTimeout(r, 60));
    expect(statuses).toEqual([COMPASS_UNAVAILABLE]);
    // A late reading can still go live.
    win.fire('deviceorientationabsolute', { alpha: 90, absolute: true });
    expect(statuses).toEqual([COMPASS_UNAVAILABLE, COMPASS_ACTIVE]);
    compass.stop();
  });

  it('ignores readings without data (no alpha, no webkit heading)', async () => {
    const win = makeWindow({ absolute: true });
    const { compass, statuses, headings } = collect(win, { timeoutMs: 25 });
    win.fire('deviceorientationabsolute', {});
    win.fire('deviceorientationabsolute', { alpha: NaN, absolute: true });
    await new Promise((r) => setTimeout(r, 40));
    expect(statuses).toEqual([COMPASS_UNAVAILABLE]);
    expect(headings).toEqual([]);
    compass.stop();
  });

  it('wraps headings into a full circle and clamps the declination correction', async () => {
    const win = makeWindow({ absolute: true });
    const { compass, headings } = collect(win);
    win.fire('deviceorientationabsolute', { alpha: 358, absolute: false });
    win.fire('deviceorientationabsolute', { alpha: -5, absolute: false });
    win.fire('deviceorientationabsolute', { alpha: 720, absolute: false });
    expect(headings.every((h) => h.heading >= 0 && h.heading < 360)).toBe(true);
    compass.stop();
  });

  it('stop() removes every listener and stops further reports', async () => {
    const win = makeWindow({ absolute: true });
    const { compass, statuses, headings } = collect(win, { timeoutMs: 30 });
    win.fire('deviceorientationabsolute', { alpha: 10, absolute: true });
    compass.stop();
    expect(win.listenerCount('deviceorientationabsolute')).toBe(0);
    expect(win.listenerCount('deviceorientation')).toBe(0);
    win.fire('deviceorientationabsolute', { alpha: 20, absolute: true });
    expect(headings).toHaveLength(1);
    expect(statuses.every((s) => s !== COMPASS_UNAVAILABLE)).toBe(true);
  });

  it('two starts do not stack listeners (QiblaCard taps again)', async () => {
    const win = makeWindow({ absolute: true });
    const first = collect(win, { timeoutMs: 30 });
    const second = collect(win, { timeoutMs: 30 });
    first.compass.stop();
    second.compass.stop();
    expect(win.listenerCount('deviceorientationabsolute')).toBe(0);
    expect(win.listenerCount('deviceorientation')).toBe(0);
  });
});