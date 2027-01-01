import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LOCATION_ANSWER_LIMIT_MS,
  LocationError,
  LocationErrorType,
  findLocation,
} from '../src/services/geolocation';

// A fake navigator.geolocation that answers the way a browser would.
function mockGeolocation(answer) {
  return {
    getCurrentPosition: vi.fn((onSuccess, onError, options) => {
      answer(onSuccess, onError, options);
    }),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('findLocation (mocked navigator.geolocation)', () => {
  it('success: resolves to a place rounded to 2 decimals in the device time zone', async () => {
    const geolocation = mockGeolocation((ok) => ok({ coords: { latitude: 1.126478, longitude: 104.052961 } }));
    const place = await findLocation({ geolocation, timeZone: 'Asia/Jakarta' });
    expect(place).toEqual({ kind: 'location', name: 'My location', latitude: 1.13, longitude: 104.05, timeZone: 'Asia/Jakarta' });
    const options = geolocation.getCurrentPosition.mock.calls[0][2];
    expect(options).toMatchObject({ enableHighAccuracy: false, timeout: 10000 });
  });

  it('success near 0: never returns -0', async () => {
    const geolocation = mockGeolocation((ok) => ok({ coords: { latitude: -0.001, longitude: -0.004 } }));
    const place = await findLocation({ geolocation, timeZone: 'UTC' });
    expect(Object.is(place.latitude, 0)).toBe(true);
    expect(Object.is(place.longitude, 0)).toBe(true);
  });

  it('denied: rejects with location-denied', async () => {
    const geolocation = mockGeolocation((_ok, fail) => fail({ code: 1, message: 'User denied Geolocation' }));
    const error = await findLocation({ geolocation }).catch((e) => e);
    expect(error).toBeInstanceOf(LocationError);
    expect(error.type).toBe(LocationErrorType.DENIED);
  });

  it('timeout from the browser: rejects with location-timeout', async () => {
    const geolocation = mockGeolocation((_ok, fail) => fail({ code: 3, message: 'Timeout expired' }));
    await expect(findLocation({ geolocation })).rejects.toMatchObject({ type: LocationErrorType.TIMEOUT });
  });

  it('timeout when the browser never answers (prompt left open)', async () => {
    vi.useFakeTimers();
    const geolocation = mockGeolocation(() => {});
    const pending = findLocation({ geolocation });
    const settled = expect(pending).rejects.toMatchObject({ type: LocationErrorType.TIMEOUT });
    await vi.advanceTimersByTimeAsync(LOCATION_ANSWER_LIMIT_MS);
    await settled;
  });

  it('unavailable: position error code 2, bad coordinates, or a throwing API', async () => {
    const codeTwo = mockGeolocation((_ok, fail) => fail({ code: 2 }));
    await expect(findLocation({ geolocation: codeTwo })).rejects.toMatchObject({ type: LocationErrorType.UNAVAILABLE });
    const badCoords = mockGeolocation((ok) => ok({ coords: { latitude: 123, longitude: 'x' } }));
    await expect(findLocation({ geolocation: badCoords })).rejects.toMatchObject({ type: LocationErrorType.UNAVAILABLE });
    const throws = { getCurrentPosition: () => { throw new Error('boom'); } };
    await expect(findLocation({ geolocation: throws })).rejects.toMatchObject({ type: LocationErrorType.UNAVAILABLE });
  });

  it('unsupported: no geolocation in this browser', async () => {
    await expect(findLocation({ geolocation: undefined })).rejects.toMatchObject({ type: LocationErrorType.UNSUPPORTED });
  });

  it('a late answer after the limit is ignored', async () => {
    vi.useFakeTimers();
    let late;
    const geolocation = mockGeolocation((ok) => {
      late = ok;
    });
    const pending = findLocation({ geolocation, timeZone: 'UTC' });
    const settled = expect(pending).rejects.toMatchObject({ type: LocationErrorType.TIMEOUT });
    await vi.advanceTimersByTimeAsync(LOCATION_ANSWER_LIMIT_MS);
    late({ coords: { latitude: 1, longitude: 2 } });
    await settled;
  });
});
