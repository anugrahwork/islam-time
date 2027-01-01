// src/components/LocationPanel.jsx
// Where the times are for: the current place, "Use my location" and the
// city search. A failed location request never changes the place; the
// times on screen stay, and a message says what happened.

import { LocationErrorType } from '../services/geolocation';
import { placeSubtitle, placeTitle } from '../services/places';
import Card from './Card';
import CitySearch from './CitySearch';
import { LocateIcon, PinIcon } from './Icons';

function errorMessage(type, placeName) {
  const kept = `The times shown are still for ${placeName}.`;
  switch (type) {
    case LocationErrorType.DENIED:
      return `Location access is blocked. ${kept} To use your location, allow it in your browser’s site settings, or search for a city.`;
    case LocationErrorType.TIMEOUT:
      return `Finding your position took too long. ${kept} Try again, or search for a city.`;
    case LocationErrorType.UNSUPPORTED:
      return `This browser cannot share your location. ${kept} Search for a city instead.`;
    default:
      return `Your device could not find its position. ${kept} Try again, or search for a city.`;
  }
}

export default function LocationPanel({ place, zone, locating, locationError, onLocate, onChoose }) {
  return (
    <Card id="location" title="Location" icon={PinIcon}>
      <p className="mt-3 text-ink">
        <span className="font-semibold">{placeTitle(place)}</span>
        <span className="block text-sm text-ink-muted">
          {placeSubtitle(place)} · {zone}
        </span>
      </p>

      <button
        type="button"
        onClick={() => {
          if (!locating) onLocate();
        }}
        aria-disabled={locating ? 'true' : undefined}
        aria-describedby={locationError ? 'location-error' : undefined}
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-4 py-2.5 font-semibold text-accent-ink shadow-sm hover:brightness-105 aria-disabled:cursor-progress aria-disabled:opacity-80"
      >
        <LocateIcon size={18} />
        {locating ? 'Finding your location…' : 'Use my location'}
      </button>
      {locationError && (
        <p id="location-error" role="alert" className="mt-3 rounded-xl border border-accent bg-surface-alt px-3 py-2 text-sm text-ink">
          {errorMessage(locationError, placeTitle(place))}
        </p>
      )}

      <CitySearch onChoose={onChoose} />

      <p className="mt-4 text-xs text-ink-muted">
        Your position is asked for only when you tap the button. It is rounded to about 1 km and kept on this
        device; the times and the Qibla are calculated here, so it is never sent anywhere.
      </p>
    </Card>
  );
}
