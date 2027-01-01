// src/services/storage.js
//
// What the app keeps on this device, in localStorage, and nothing else:
//   islam-time:settings  calculation method, Asr madhab, theme choice
//   islam-time:place     the last place chosen (a region or rounded coordinates)
// Entries are versioned and checked when read; anything unusable is deleted
// and the defaults are used. Clearing the site's data removes both.

import { DEFAULT_MADHAB, DEFAULT_METHOD, isMadhab, isMethod } from './prayerTimes';
import { normalizePlace } from './places';
import { isPhase } from './sky';

export const SETTINGS_KEY = 'islam-time:settings';
export const PLACE_KEY = 'islam-time:place';
// Version 2 introduced "Automatic by country" as the default method.
// Version 1 entries whose method was the old default (kemenag) — the user
// never picked it — migrate to 'auto' (which resolves back to Kemenag for
// Indonesia); other version 1 choices are kept.
const VERSION = 2;
const OLD_DEFAULT_METHOD = 'kemenag';

export const DEFAULT_SETTINGS = Object.freeze({
  method: DEFAULT_METHOD,
  madhab: DEFAULT_MADHAB,
  theme: 'auto', // 'auto' follows the sky; otherwise one of PHASE_IDS
});

function read(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null; // storage blocked
  }
}

function write(key, value) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify({ version: VERSION, ...value }));
    return true;
  } catch {
    return false; // storage blocked or full; the app works without it
  }
}

function remove(key) {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    // storage blocked; nothing to delete
  }
}

export function normalizeSettings(value) {
  return {
    method: isMethod(value?.method) ? value.method : DEFAULT_SETTINGS.method,
    madhab: isMadhab(value?.madhab) ? value.madhab : DEFAULT_SETTINGS.madhab,
    theme: value?.theme === 'auto' || isPhase(value?.theme) ? value.theme : DEFAULT_SETTINGS.theme,
  };
}

// A v1 settings entry, brought up to v2: the old default (kemenag, which
// meant "what Kemenag uses for Indonesia") becomes the new default
// (automatic by country, which still resolves to Kemenag for Indonesia).
// An explicit other choice stays, re-validated below.
function migrateSettings(entry) {
  const migrated = { ...entry };
  if (migrated.method === OLD_DEFAULT_METHOD) migrated.method = DEFAULT_SETTINGS.method;
  return normalizeSettings(migrated);
}

export function loadSettings() {
  const raw = read(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const entry = JSON.parse(raw);
    if (entry?.version === VERSION) return normalizeSettings(entry);
    if (entry?.version === 1) return migrateSettings(entry);
  } catch {
    // corrupt JSON; deleted below
  }
  remove(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings) {
  const { method, madhab, theme } = normalizeSettings(settings);
  return write(SETTINGS_KEY, { method, madhab, theme });
}

// The remembered place, or null (then the app opens on Batam).
export function loadPlace() {
  const raw = read(PLACE_KEY);
  if (!raw) return null;
  try {
    const entry = JSON.parse(raw);
    const place = entry?.version === VERSION ? normalizePlace(entry.place) : null;
    if (place) return place;
  } catch {
    // corrupt JSON; deleted below
  }
  remove(PLACE_KEY);
  return null;
}

export function savePlace(place) {
  const clean = normalizePlace(place);
  return clean ? write(PLACE_KEY, { place: clean }) : false;
}
