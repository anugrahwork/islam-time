// src/App.jsx
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import CountdownRing from './components/CountdownRing';
import { CrescentIcon, ClockIcon } from './components/Icons';
import Card from './components/Card';
import LocationPanel from './components/LocationPanel';
import PrayerList from './components/PrayerList';
import QiblaCard from './components/QiblaCard';
import SettingsPanel from './components/SettingsPanel';
import SkyScene from './components/SkyScene';
import useNow from './hooks/useNow';
import { LocationError, LocationErrorType, findLocation } from './services/geolocation';
import { formatHijri, formatHijriArabic, hijriDate } from './services/hijri';
import { DEFAULT_PLACE, placeSpoken, placeSubtitle, placeTitle } from './services/places';
import { PRAYERS, calculateTimes, methodLabel, resolveMethodId } from './services/prayerTimes';
import { durationWords, formatCountdown, nextEvent, previousEvent, progressBetween, secondsUntil } from './services/schedule';
import { PHASE_LABELS, skyPhaseAt } from './services/sky';
import { loadPlace, loadSettings, savePlace, saveSettings } from './services/storage';
import { applyTheme } from './services/themes';
import { addDays, dateKey, formatClock, formatLongDate, zoneLabel, zonedDate } from './services/time';

const PRAYER_BY_ID = Object.fromEntries(PRAYERS.map((p) => [p.id, p]));

// Yesterday, today and tomorrow at the place, for the countdown across
// midnight and the ring before Fajr. `method` is the concrete method:
// "Automatic by country" is resolved before this is called.
function daysFor(place, todayKey, method, madhab) {
  const [year, month, day] = todayKey.split('-').map(Number);
  const today = { year, month, day };
  const opts = { method, madhab };
  return {
    today,
    yesterdayTimes: calculateTimes(place, addDays(today, -1), opts),
    todayTimes: calculateTimes(place, today, opts),
    tomorrowTimes: calculateTimes(place, addDays(today, 1), opts),
  };
}

const nextKeyOf = (next) => `${next.id}|${next.time.getTime()}`;

// The next time at a place: { key, text: "Next prayer: Asr at 15:35." }
function describeNext(place, method, madhab, now = new Date()) {
  const d = daysFor(place, dateKey(zonedDate(now, place.timeZone)), method, madhab);
  const next = nextEvent(now, d.todayTimes, d.tomorrowTimes);
  const when = `${formatClock(next.time, place.timeZone)}${next.day === 'tomorrow' ? ' tomorrow' : ''}`;
  const text =
    next.id === 'sunrise' ? `Sunrise, the end of Fajr time, at ${when}.` : `Next prayer: ${PRAYER_BY_ID[next.id].name} at ${when}.`;
  return { key: nextKeyOf(next), text };
}

export default function App() {
  const now = useNow();
  const [settings, setSettings] = useState(loadSettings);
  const [place, setPlace] = useState(() => loadPlace() ?? DEFAULT_PLACE);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const locatingRef = useRef(false);
  const requestRef = useRef(0);
  // The clock of the latest render, for handlers that describe the next time.
  const nowRef = useRef(now);
  nowRef.current = now;

  const todayKey = dateKey(zonedDate(now, place.timeZone));
  // The concrete method behind the setting: "Automatic by country" resolves
  // through the place's country (offline, from the bundled place data or the
  // nearest-country grid for "My location").
  const method = useMemo(() => resolveMethodId(settings.method, place), [settings.method, place]);
  // What the automatic method resolved to on the last render, for the
  // handlers that must know whether a place change also changed the method.
  const methodRef = useRef(method);
  methodRef.current = method;
  const methodText = settings.method === 'auto' ? `Automatic by country (now: ${methodLabel(method)})` : methodLabel(settings.method);
  const days = useMemo(() => daysFor(place, todayKey, method, settings.madhab), [place, todayKey, method, settings.madhab]);
  const next = nextEvent(now, days.todayTimes, days.tomorrowTimes);
  const previous = previousEvent(now, days.todayTimes, days.yesterdayTimes);
  const autoPhase = skyPhaseAt(now, days.todayTimes);
  const phase = settings.theme === 'auto' ? autoPhase : settings.theme;
  const hijri = useMemo(() => hijriDate(days.today, method), [days.today, method]);
  const zone = zoneLabel(now, place.timeZone);
  const waitSeconds = secondsUntil(now, next.time);

  // Colours before the first paint, then smooth changes from the next frame.
  useLayoutEffect(() => {
    applyTheme(phase);
  }, [phase]);
  useEffect(() => {
    const root = document.documentElement;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        root.dataset.ready = 'true';
      });
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);

  // Screen readers hear when the next prayer changes. Changes the visitor
  // caused (place, method) are announced by their handlers instead.
  const announce = useCallback((text) => {
    // A no-break space makes a repeated message count as new.
    setAnnouncement((current) => (current === text ? `${text}\u00a0` : text));
  }, []);
  const nextKey = nextKeyOf(next);
  // The next time the visitor has already been told about.
  const announcedNext = useRef(nextKey);
  useEffect(() => {
    if (announcedNext.current === nextKey) return;
    const described = describeNext(place, method, settings.madhab, now);
    announcedNext.current = nextKey;
    announce(described.text);
  }, [nextKey, place, method, settings.madhab, now, announce]);

  const choosePlace = useCallback(
    (newPlace) => {
      requestRef.current += 1; // a pending "Use my location" no longer applies
      locatingRef.current = false;
      setLocating(false);
      setLocationError(null);
      setPlace(newPlace);
      savePlace(newPlace);
      // The automatic method may change with the new place's country; if it
      // did, always name what is now in effect.
      const newMethod = resolveMethodId(settings.method, newPlace);
      const described = describeNext(newPlace, newMethod, settings.madhab, nowRef.current);
      announcedNext.current = described.key;
      const methodNow = settings.method === 'auto' && newMethod !== methodRef.current ? `, using ${methodLabel(newMethod)}` : '';
      announce(`Location set to ${placeSpoken(newPlace)}${methodNow}. ${described.text}`);
    },
    [announce, settings]
  );

  // The only place the browser is asked for the visitor's position.
  const handleLocate = useCallback(async () => {
    if (locatingRef.current) return;
    locatingRef.current = true;
    const request = ++requestRef.current;
    setLocationError(null);
    setLocating(true);
    announce('Finding your location…');
    try {
      const found = await findLocation();
      if (request !== requestRef.current) return;
      choosePlace(found);
    } catch (err) {
      if (request !== requestRef.current) return;
      // The place and its times stay; only a message is added.
      locatingRef.current = false;
      setLocating(false);
      setLocationError(err instanceof LocationError ? err.type : LocationErrorType.UNAVAILABLE);
    }
  }, [announce, choosePlace]);

  const changeSettings = useCallback(
    (patch) => {
      const updated = { ...settings, ...patch };
      setSettings(updated);
      saveSettings(updated);
      if (patch.method || patch.madhab) {
        const newMethod = resolveMethodId(updated.method, place);
        const described = describeNext(place, newMethod, updated.madhab, nowRef.current);
        announcedNext.current = described.key;
        let what;
        if (patch.method) {
          what =
            updated.method === 'auto'
              ? `Automatic by country (now: ${methodLabel(newMethod)} for ${place.country || 'this place'})`
              : methodLabel(updated.method);
        } else {
          what = updated.madhab === 'hanafi' ? 'Hanafi Asr' : 'standard Asr';
        }
        announce(`Times recalculated with ${what}. ${described.text}`);
      }
    },
    [announce, place, settings]
  );

  const nextPrayer = PRAYER_BY_ID[next.id];
  return (
    <>
      <main>
        <SkyScene phase={phase}>
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pt-4 sm:px-6">
            <h1 className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-base font-bold text-ink">
              <CrescentIcon className="text-accent" />
              Islam Time
            </h1>
            <p className="glass rounded-full px-3 py-1.5 text-sm font-semibold text-ink">
              <span className="sr-only">Sky theme: </span>
              {PHASE_LABELS[phase]}
            </p>
          </div>

          <section aria-labelledby="next-heading" className="mx-auto max-w-6xl px-4 pt-6 pb-2 sm:px-6 sm:pt-8">
            <h2 id="next-heading" className="sr-only">
              Next prayer
            </h2>
            <CountdownRing
              prayer={nextPrayer}
              clock={formatClock(next.time, place.timeZone)}
              countdown={formatCountdown(waitSeconds)}
              spokenWait={durationWords(waitSeconds)}
              progress={progressBetween(now, previous.time, next.time)}
              tomorrow={next.day === 'tomorrow'}
            />
            <div className="glass mx-auto mt-5 w-fit max-w-full rounded-2xl px-4 py-2.5 text-center">
              <p className="font-semibold text-ink">
                {placeTitle(place)}
                <span className="font-normal text-ink-muted"> · {place.kind === 'location' ? placeSubtitle(place) : zone}</span>
              </p>
              <p className="text-sm text-ink-muted">{formatLongDate(days.today)}</p>
              {hijri && (
                <p className="text-sm text-ink-muted">
                  {formatHijri(hijri)}
                  <span lang="ar" dir="rtl" aria-hidden="true" className="ml-2 inline-block font-arabic text-base text-accent">
                    {formatHijriArabic(hijri)}
                  </span>
                </p>
              )}
            </div>
          </section>
        </SkyScene>

        <div className="mx-auto grid max-w-6xl gap-4 px-4 pt-4 pb-8 sm:px-6 lg:grid-cols-2 lg:gap-6">
          <Card id="times" title="Prayer times today" icon={ClockIcon}>
            <p className="mt-1 text-sm text-ink-muted">
              {placeTitle(place)} · {zone} · {methodText}
            </p>
            <PrayerList
              times={days.todayTimes}
              timeZone={place.timeZone}
              nextId={next.id}
              nextIsToday={next.day === 'today'}
            />
            {next.day === 'tomorrow' && (
              <p className="mt-3 text-sm text-ink-muted">
                Isha has begun. Tomorrow’s Fajr is at{' '}
                <span className="font-semibold text-ink tabular-nums">{formatClock(next.time, place.timeZone)}</span>.
              </p>
            )}
          </Card>

          <QiblaCard place={place} />

          <LocationPanel
            place={place}
            zone={zone}
            locating={locating}
            locationError={locationError}
            onLocate={handleLocate}
            onChoose={choosePlace}
          />

          <SettingsPanel settings={settings} place={place} autoPhase={autoPhase} onChange={changeSettings} />
        </div>

        {/* One polite message at a time for screen readers. */}
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </div>
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 text-center text-sm text-ink-muted sm:px-6">
        <p className="text-base font-semibold text-ink">No ads. No account. No tracking.</p>
        <p className="mt-2">
          Times are calculated on this device with{' '}
          <a className="font-semibold text-accent underline underline-offset-2" href="https://github.com/batoulapps/adhan-js">
            adhan
          </a>
          . City data from{' '}
          <a className="font-semibold text-accent underline underline-offset-2" href="https://www.geonames.org/copyright.html">
            GeoNames
          </a>{' '}
          (CC BY 4.0). Kemenag RI method, regions and Hijri calendar from{' '}
          <a className="font-semibold text-accent underline underline-offset-2" href="https://sihat.kemenag.go.id/">
            SIHAT, Kementerian Agama RI
          </a>
          .
        </p>
        <p className="mt-1">Free forever. MIT License.</p>
      </footer>
    </>
  );
}
