// src/services/compass.js
//
// The live phone compass behind the Qibla dial: it turns the device's
// orientation sensor into a true-north heading for the current place.
//
//   - iOS (Safari 13+): orientation readings need permission, and
//     DeviceOrientationEvent.requestPermission() must be called from a
//     user gesture — the app never asks on page load, only when the
//     "Use phone compass" button is tapped. Once granted, iOS delivers
//     webkitCompassHeading, which is already relative to true north.
//   - Android and other browsers: 'deviceorientationabsolute' delivers a
//     true-north alpha when the device has absolute-orientation sensors;
//     otherwise 'deviceorientation' gives a magnetic heading that this
//     service corrects with the official WMM2025 magnetic model
//     (src/services/magneticDeclination.js) to true north.
//
// Statuses: idle -> requesting (iOS permission is being asked)
//           idle -> active        (readings are flowing)
//           idle -> unsupported   (the platform has no orientation events)
//           idle -> unavailable   (no reading ever arrived: no sensor,
//                                  sensor off, or the page is blocked)
//           requesting -> active | denied
//
// The caller owns the lifecycle: startCompass returns a stop() that removes
// every listener and timer. The tests assert that stop() really cleans up.

import { magneticDeclination } from './magneticDeclination';

export const COMPASS_IDLE = 'idle';
export const COMPASS_REQUESTING = 'requesting';
export const COMPASS_ACTIVE = 'active';
export const COMPASS_DENIED = 'denied';
export const COMPASS_UNAVAILABLE = 'unavailable';
export const COMPASS_UNSUPPORTED = 'unsupported';

// What the platform offers, without touching any sensor or permission.
export function compassCapabilities(win = globalThis) {
  const DOE = win?.DeviceOrientationEvent;
  if (!DOE) return { supported: false, needsPermission: false, hasAbsolute: false };
  return {
    supported: true,
    needsPermission: typeof DOE.requestPermission === 'function',
    hasAbsolute: 'ondeviceorientationabsolute' in win,
  };
}

const clampHeading = (value) => ((value % 360) + 360) % 360;

// A true-north heading in degrees (0..360, clockwise from north), or null
// when the event carries nothing usable.
function headingFromEvent(event, declinationDegrees) {
  if (!event) return null;
  const webkit = event.webkitCompassHeading;
  if (typeof webkit === 'number' && Number.isFinite(webkit)) {
    // iOS: already true north.
    return { heading: clampHeading(webkit), source: 'true' };
  }
  const alpha = event.alpha;
  if (typeof alpha !== 'number' || !Number.isFinite(alpha)) return null;
  if (event.absolute === true) return { heading: clampHeading(alpha), source: 'true' };
  // A magnetic heading (absolute === false): add the east-positive
  // declination to point at true north instead of magnetic north.
  return { heading: clampHeading(alpha + declinationDegrees), source: 'corrected' };
}

// Starts the compass for a place. Calls onStatus(status) on transitions and
// onHeading({ heading, source }) for every usable reading. Returns
// { stop }.
export function startCompass({ place, onHeading, onStatus, win = globalThis, timeoutMs = 6000, firstReadingMs = 1500 } = {}) {
  const cap = compassCapabilities(win);
  let active = true;
  let everRead = false;
  let unavailableTimer = null;
  let cleanups = [];

  const clearTimers = () => {
    if (unavailableTimer !== null) {
      clearTimeout(unavailableTimer);
      unavailableTimer = null;
    }
  };

  const stop = () => {
    if (!active) return;
    active = false;
    clearTimers();
    cleanups.forEach((fn) => fn());
    cleanups = [];
  };

  const report = (status) => {
    if (active) onStatus?.(status);
  };

  const handleEvent = (event) => {
    const reading = headingFromEvent(event, magneticDeclination(place.latitude, place.longitude, { date: new Date() }));
    if (!reading) return;
    if (!everRead) {
      everRead = true;
      clearTimers();
      report(COMPASS_ACTIVE);
    }
    if (active) onHeading?.(reading);
  };

  const listen = (type) => {
    const handler = (event) => handleEvent(event);
    win.addEventListener(type, handler);
    return () => win.removeEventListener(type, handler);
  };

  const finishSetup = () => {
    if (!active) return;
    if (cap.hasAbsolute) cleanups.push(listen('deviceorientationabsolute'));
    cleanups.push(listen('deviceorientation'));
    // If nothing arrives after a while, say so — but keep listening, a
    // reading may start later (screen sensor delays, wake from sleep).
    unavailableTimer = setTimeout(() => {
      if (active && !everRead) report(COMPASS_UNAVAILABLE);
    }, timeoutMs);
  };

  const run = async () => {
    if (!cap.supported) {
      report(COMPASS_UNSUPPORTED);
      return;
    }
    if (cap.needsPermission) {
      report(COMPASS_REQUESTING);
      let granted = false;
      try {
        // Must be called from the tap handler; see the file comment.
        granted = (await win.DeviceOrientationEvent.requestPermission()) === 'granted';
      } catch {
        granted = false;
      }
      if (!active) return;
      if (!granted) {
        report(COMPASS_DENIED);
        return;
      }
    }
    finishSetup();
  };

  run();
  return { stop };
}