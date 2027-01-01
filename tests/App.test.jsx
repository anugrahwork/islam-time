// @vitest-environment jsdom
//
// The whole app in jsdom with a fake clock and a mocked
// navigator.geolocation. Times are Kota Batam's official Kemenag times for
// 1 January 2027: Subuh 04:44, Terbit 06:02, Dzuhur 12:11, Ashar 15:35,
// Maghrib 18:12, Isya 19:26 (WIB, UTC+7).

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import App from '../src/App.jsx';

const wib = (clock) => new Date(`2027-01-01T${clock}+07:00`);

function setGeolocation(getCurrentPosition) {
  const geolocation = { getCurrentPosition: vi.fn(getCurrentPosition) };
  Object.defineProperty(window.navigator, 'geolocation', { value: geolocation, configurable: true });
  return geolocation;
}

// A fake DeviceOrientationEvent on window, like Safari's: requestPermission
// answers and deviceorientation events can be fired. Returns { DOE, fire }.
function fakeIOSCompass(permission = 'granted') {
  const DOE = class {
    static requestPermission() {
      return Promise.resolve(permission);
    }
  };
  Object.defineProperty(window, 'DeviceOrientationEvent', { value: DOE, configurable: true });
  return { DOE, fire: fireOrientation };
}

// A fake Android browser: DeviceOrientationEvent without requestPermission,
// and the absolute-orientation events flag.
function fakeAndroidCompass() {
  Object.defineProperty(window, 'DeviceOrientationEvent', { value: class {}, configurable: true });
  Object.defineProperty(window, 'ondeviceorientationabsolute', { value: null, configurable: true });
  return { fire: fireOrientation };
}

// Dispatches a real deviceorientation event whose props the service reads.
function fireOrientation(props) {
  const event = new Event('deviceorientation');
  Object.defineProperties(event, Object.fromEntries(Object.entries(props).map(([k, v]) => [k, { value: v }])));
  window.dispatchEvent(event);
}

const rowTimes = () => [...document.querySelectorAll('[data-prayer]')].map((r) => r.lastElementChild.textContent);
const nextRow = () => document.querySelector('[data-next="true"]')?.dataset.prayer ?? null;
const liveText = () => document.querySelector('[role="status"][aria-live="polite"]').textContent.trim();
const timer = () => screen.getByRole('timer').textContent;

async function tick(ms) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ now: wib('15:00:00') });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  delete window.navigator.geolocation;
  delete document.documentElement.dataset.phase;
  delete window.DeviceOrientationEvent;
  delete window.ondeviceorientationabsolute;
});

describe('first screen', () => {
  it('opens on Kota Batam with the official times and never asks for the location', () => {
    const geolocation = setGeolocation(() => {});
    render(<App />);
    expect(screen.getAllByText('Kota Batam').length).toBeGreaterThan(0);
    expect(rowTimes()).toEqual(['04:44', '06:02', '12:11', '15:35', '18:12', '19:26']);
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
    expect(screen.getByText('23 Rajab 1448 AH')).toBeTruthy();
    expect(screen.getByText('No ads. No account. No tracking.')).toBeTruthy();
  });

  it('highlights the next prayer and counts down live', async () => {
    render(<App />);
    expect(nextRow()).toBe('asr');
    expect(document.querySelector('[data-prayer="asr"]').textContent).toContain('Next');
    expect(timer()).toBe('00:35:00');
    await tick(1005);
    expect(timer()).toBe('00:34:59');
    await tick(1000);
    expect(timer()).toBe('00:34:58');
  });

  it('moves to the following prayer at the exact minute and announces it', async () => {
    vi.setSystemTime(wib('15:34:58'));
    render(<App />);
    expect(nextRow()).toBe('asr');
    expect(liveText()).toBe('');
    await tick(2100);
    expect(nextRow()).toBe('maghrib');
    expect(liveText()).toBe('Next prayer: Maghrib at 18:12.');
  });

  it("after Isha counts down to tomorrow's Fajr", () => {
    vi.setSystemTime(wib('21:00:00'));
    render(<App />);
    expect(nextRow()).toBeNull();
    expect(screen.getByRole('timer').closest('div').textContent).toContain('tomorrow');
    expect(timer()).toBe('07:45:00');
  });

  it('follows the sky: the theme changes with the prayer phases', async () => {
    vi.setSystemTime(wib('15:34:59'));
    render(<App />);
    expect(document.documentElement.dataset.phase).toBe('day');
    await tick(1100);
    expect(document.documentElement.dataset.phase).toBe('asr');
  });
});

describe('Use my location (mocked geolocation)', () => {
  it('success: rounds to 2 decimals, recalculates, announces and remembers', async () => {
    // "My location" shows times in the device's own zone; this device is in WIB.
    const originalTz = process.env.TZ;
    process.env.TZ = 'Asia/Jakarta';
    onTestFinished(() => {
      process.env.TZ = originalTz;
    });
    setGeolocation((ok) => ok({ coords: { latitude: -6.172912, longitude: 106.818701 } }));
    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    });
    expect(screen.getAllByText('My location').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/6\.17° S, 106\.82° E/).length).toBeGreaterThan(0);
    // Jakarta-area times (official Kota Adm. Jakarta Pusat on 1 Jan 2027: 04:19 05:38 12:00 15:26 18:14 19:29).
    expect(rowTimes()).toEqual(['04:19', '05:38', '12:00', '15:26', '18:14', '19:29']);
    expect(liveText()).toBe('Location set to your location, 6.17° S, 106.82° E. Next prayer: Asr at 15:26.');
    const stored = JSON.parse(localStorage.getItem('islam-time:place'));
    expect(stored.place).toMatchObject({ kind: 'location', latitude: -6.17, longitude: 106.82 });
  });

  it('denied: keeps the times on screen and says what happened', async () => {
    setGeolocation((_ok, fail) => fail({ code: 1 }));
    render(<App />);
    const before = rowTimes();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    });
    expect(screen.getByRole('alert').textContent).toMatch(/Location access is blocked.*still for Kota Batam/);
    expect(rowTimes()).toEqual(before);
    expect(localStorage.getItem('islam-time:place')).toBeNull();
  });

  it('timeout: keeps the times on screen and suggests trying again', async () => {
    setGeolocation((_ok, fail) => fail({ code: 3 }));
    render(<App />);
    const before = rowTimes();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    });
    expect(screen.getByRole('alert').textContent).toMatch(/took too long.*Try again/);
    expect(rowTimes()).toEqual(before);
  });

  it('while waiting, a second tap does not ask again', async () => {
    const geolocation = setGeolocation(() => {});
    render(<App />);
    const button = screen.getByRole('button', { name: 'Use my location' });
    await act(async () => {
      fireEvent.click(button);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Finding your location/ }));
    });
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(liveText()).toBe('Finding your location…');
  });
});

describe('city search and settings', () => {
  it('finds a region offline and switches to it', async () => {
    render(<App />);
    const box = screen.getByRole('combobox', { name: /Search a city/ });
    await act(async () => {
      fireEvent.focus(box);
      fireEvent.change(box, { target: { value: 'jakarta pusat' } });
    });
    await vi.waitFor(() => expect(screen.getByRole('option', { name: /Jakarta Pusat/ })).toBeTruthy());
    expect(box.getAttribute('aria-expanded')).toBe('true');
    await act(async () => {
      fireEvent.keyDown(box, { key: 'Enter' });
    });
    expect(rowTimes()).toEqual(['04:19', '05:38', '12:00', '15:26', '18:14', '19:29']);
    expect(liveText()).toBe('Location set to Kota Administrasi Jakarta Pusat, DKI Jakarta. Next prayer: Asr at 15:26.');
  });

  it('method and Asr madhab recalculate the times and are saved on the device', async () => {
    render(<App />);
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Calculation method'), { target: { value: 'mwl' } });
    });
    expect(rowTimes()[0]).not.toBe('04:44');
    expect(liveText()).toMatch(/^Times recalculated with Muslim World League\./);
    await act(async () => {
      fireEvent.click(screen.getByLabelText(/Hanafi/));
    });
    const asr = rowTimes()[3];
    expect(asr > '15:35').toBe(true);
    expect(JSON.parse(localStorage.getItem('islam-time:settings'))).toMatchObject({ method: 'mwl', madhab: 'hanafi' });
  });

  it('a manual theme overrides the sky and is saved', async () => {
    render(<App />);
    expect(document.documentElement.dataset.phase).toBe('day');
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Theme'), { target: { value: 'night' } });
    });
    expect(document.documentElement.dataset.phase).toBe('night');
    expect(document.documentElement.style.getPropertyValue('--sky-1')).toBe('#030712');
    expect(JSON.parse(localStorage.getItem('islam-time:settings')).theme).toBe('night');
  });
});

describe('Qibla compass', () => {
  const dial = () => document.querySelector('[data-qibla-dial]');
  const compassStatus = () => document.querySelector('[data-status]');
  const compassButton = () => screen.getByRole('button', { name: /Use phone compass|Stop compass|Starting compass/ });

  it('shows the button and a fixed dial on load, and asks no permission and no sensor data', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Use phone compass' })).toBeTruthy();
    // The dial is static: no live heading attribute.
    expect(dial().getAttribute('data-live')).toBeNull();
    expect(dial().getAttribute('aria-label')).toContain('293.1 degrees');
  });

  it('never calls requestPermission before the button is tapped', async () => {
    const { DOE } = fakeIOSCompass();
    const spy = vi.spyOn(DOE, 'requestPermission');
    render(<App />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(spy).not.toHaveBeenCalled();
  });

  it('iOS: tapping the button asks, and a webkitCompassHeading spins the dial live', async () => {
    const { DOE } = fakeIOSCompass('granted');
    const spy = vi.spyOn(DOE, 'requestPermission');
    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use phone compass' }));
    });
    expect(spy).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireOrientation({ webkitCompassHeading: 250.0, alpha: 250.0, absolute: false });
    });
    expect(dial().getAttribute('data-live')).toBe('true');
    expect(dial().getAttribute('data-heading')).toBe('250.0');
    expect(screen.getByRole('button', { name: 'Stop compass' })).toBeTruthy();
    expect(screen.getByText(/Phone heading 250° true north/)).toBeTruthy();
  });

  it('the dial rotation is the live heading and the Qibla is reached when they meet', async () => {
    fakeIOSCompass('granted');
    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use phone compass' }));
    });
    // Batam's bearing is 293.1°; facing it means "facing the Qibla".
    await act(async () => {
      fireOrientation({ webkitCompassHeading: 293.1, alpha: 293.1, absolute: false });
    });
    expect(screen.getByText('You are facing the Qibla.')).toBeTruthy();
    expect(dial().getAttribute('data-heading')).toBe('293.1');
    // 93° short of the Qibla: turn right.
    await act(async () => {
      fireOrientation({ webkitCompassHeading: 200.0, alpha: 200.0, absolute: false });
    });
    expect(screen.getByText(/Turn 93° to your right/)).toBeTruthy();
  });

  it('Android: applies the WMM2025 declination so the arrows meet at the true bearing', async () => {
    fakeAndroidCompass();
    render(<App />);
    const { magneticDeclination } = await import('../src/services/magneticDeclination');
    const declination = magneticDeclination(1.12647, 104.05296, { date: new Date('2027-01-01T00:00:00Z') });
    // A magnetic heading pointing at the Qibla reads bearing - declination.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use phone compass' }));
      fireOrientation({ alpha: 293.08 + declination, absolute: false });
    });
    expect(screen.getByText('You are facing the Qibla.')).toBeTruthy();
    expect(screen.getByText(/magnetic north corrected/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stop compass' }));
  });

  it('denied: a friendly message and the fixed dial stay', async () => {
    fakeIOSCompass('denied');
    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use phone compass' }));
    });
    expect(compassStatus().textContent).toMatch(/permission was denied/);
    expect(compassStatus().getAttribute('data-status')).toBe('denied');
    expect(dial().getAttribute('data-live')).toBeNull();
  });

  it('unsupported: a friendly message and the fixed dial stay', async () => {
    delete window.DeviceOrientationEvent;
    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use phone compass' }));
    });
    expect(compassStatus().textContent).toMatch(/no compass sensor/);
    expect(compassStatus().getAttribute('data-status')).toBe('unsupported');
    expect(dial().getAttribute('data-live')).toBeNull();
  });

  it('unavailable: no readings arrive, the message says so, and a late reading goes live', async () => {
    fakeAndroidCompass();
    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Use phone compass' }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6100);
    });
    expect(compassStatus().getAttribute('data-status')).toBe('unavailable');
    expect(compassStatus().textContent).toMatch(/not answering/);
    await act(async () => {
      fireOrientation({ alpha: 90, absolute: true });
    });
    expect(dial().getAttribute('data-live')).toBe('true');
  });
});
