import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  PLACE_KEY,
  SETTINGS_KEY,
  loadPlace,
  loadSettings,
  savePlace,
  saveSettings,
} from '../src/services/storage';
import { DEFAULT_PLACE } from '../src/services/places';

// A small in-memory localStorage for the Node test environment.
class MemoryStorage {
  #data = new Map();
  getItem(k) {
    return this.#data.has(k) ? this.#data.get(k) : null;
  }
  setItem(k, v) {
    this.#data.set(k, String(v));
  }
  removeItem(k) {
    this.#data.delete(k);
  }
  clear() {
    this.#data.clear();
  }
}

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

describe('settings on this device', () => {
  it('defaults to Automatic by country, standard Asr and a sky-following theme', () => {
    expect(loadSettings()).toEqual({ method: 'auto', madhab: 'shafi', theme: 'auto' });
    expect(DEFAULT_SETTINGS).toEqual({ method: 'auto', madhab: 'shafi', theme: 'auto' });
  });

  it('round-trips a saved choice', () => {
    saveSettings({ method: 'mwl', madhab: 'hanafi', theme: 'sunset' });
    expect(loadSettings()).toEqual({ method: 'mwl', madhab: 'hanafi', theme: 'sunset' });
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY))).toEqual({ version: 2, method: 'mwl', madhab: 'hanafi', theme: 'sunset' });
  });

  it('migrates a v1 entry whose method was the old Kemenag default to Automatic', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, method: 'kemenag', madhab: 'shafi', theme: 'auto' }));
    expect(loadSettings()).toEqual({ method: 'auto', madhab: 'shafi', theme: 'auto' });
  });

  it('keeps an explicitly chosen v1 method', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, method: 'makkah', madhab: 'hanafi', theme: 'night' }));
    expect(loadSettings()).toEqual({ method: 'makkah', madhab: 'hanafi', theme: 'night' });
  });

  it('rejects unknown or invalid v1 methods with the defaults', () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, method: 'x', madhab: 'y', theme: 'z' }));
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('deletes corrupt or old-version entries', () => {
    localStorage.setItem(SETTINGS_KEY, '{not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(localStorage.getItem(SETTINGS_KEY)).toBeNull();
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 99, method: 'mwl' }));
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(localStorage.getItem(SETTINGS_KEY)).toBeNull();
  });

  it('keeps working when storage is blocked', () => {
    globalThis.localStorage = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
      removeItem() {
        throw new Error('SecurityError');
      },
    };
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(saveSettings({ method: 'mwl' })).toBe(false);
    expect(loadPlace()).toBeNull();
  });
});

describe('remembered place', () => {
  it('is empty at first (the app then opens on Kota Batam)', () => {
    expect(loadPlace()).toBeNull();
  });

  it('round-trips a region and a rounded location', () => {
    savePlace(DEFAULT_PLACE);
    expect(loadPlace()).toEqual({ ...DEFAULT_PLACE });
    savePlace({ kind: 'location', name: 'My location', latitude: 1.126478, longitude: 104.052961, timeZone: 'Asia/Jakarta' });
    expect(loadPlace()).toEqual({ kind: 'location', name: 'My location', latitude: 1.13, longitude: 104.05, timeZone: 'Asia/Jakarta' });
  });

  it('never stores more than 2 decimals of a location', () => {
    savePlace({ kind: 'location', latitude: -6.172912, longitude: 106.818701, timeZone: 'Asia/Jakarta' });
    const stored = JSON.parse(localStorage.getItem(PLACE_KEY));
    expect(stored.place).toEqual({ kind: 'location', name: 'My location', latitude: -6.17, longitude: 106.82, timeZone: 'Asia/Jakarta' });
  });

  it('rejects unusable places', () => {
    expect(savePlace({ kind: 'location', latitude: 200, longitude: 0, timeZone: 'UTC' })).toBe(false);
    expect(savePlace({ kind: 'region', id: 1, name: 'X', latitude: 0, longitude: 0, timeZone: 'Not/AZone' })).toBe(false);
    localStorage.setItem(PLACE_KEY, JSON.stringify({ version: 1, place: { kind: 'planet' } }));
    expect(loadPlace()).toBeNull();
    expect(localStorage.getItem(PLACE_KEY)).toBeNull();
  });
});
