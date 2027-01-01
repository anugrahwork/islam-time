// src/services/places.js
//
// A place is what the times are calculated for:
//   { kind: 'region', id, name, region, country, countryCode, latitude, longitude, timeZone }
//     one of Indonesia's kabupaten/kota, with Kemenag's own coordinates
//   { kind: 'city', id, name, region, country, countryCode, latitude, longitude, timeZone }
//     a city anywhere in the world, from the GeoNames-based search
//   { kind: 'location', name, latitude, longitude, timeZone }
//     the device's position, rounded to 2 decimals, from "Use my location"

import { isValidTimeZone } from './time';

// Kota Batam, with the coordinates Kemenag (SIHAT) uses for it, so the first
// screen needs no lookup, no network and no permission prompt.
export const DEFAULT_PLACE = Object.freeze({
  kind: 'region',
  id: 2171,
  name: 'Kota Batam',
  region: 'Kepulauan Riau',
  country: 'Indonesia',
  countryCode: 'ID',
  latitude: 1.12647,
  longitude: 104.05296,
  timeZone: 'Asia/Jakarta',
});

export const LOCATION_NAME = 'My location';

export const isLatitude = (v) => typeof v === 'number' && Number.isFinite(v) && v >= -90 && v <= 90;
export const isLongitude = (v) => typeof v === 'number' && Number.isFinite(v) && v >= -180 && v <= 180;

// 2 decimal places (about 1 km); `|| 0` turns -0 into 0.
export function roundCoordinate(value) {
  return Math.round(value * 100) / 100 || 0;
}

export function locationPlace(latitude, longitude, timeZone) {
  return {
    kind: 'location',
    name: LOCATION_NAME,
    latitude: roundCoordinate(latitude),
    longitude: roundCoordinate(longitude),
    timeZone,
  };
}

const shortText = (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 120;

// A clean copy of a stored or chosen place, or null if it is not usable.
export function normalizePlace(place) {
  if (!place || typeof place !== 'object') return null;
  if (!isLatitude(place.latitude) || !isLongitude(place.longitude) || !isValidTimeZone(place.timeZone)) return null;
  if (place.kind === 'location') return locationPlace(place.latitude, place.longitude, place.timeZone);
  const idOk =
    place.kind === 'region' ? Number.isInteger(place.id) : place.kind === 'city' && shortText(place.id);
  if (idOk && shortText(place.name)) {
    const countryCode = typeof place.countryCode === 'string' && /^[A-Z]{2}$/.test(place.countryCode) ? place.countryCode : '';
    const extra = place.kind === 'city' ? { id: place.id.trim() } : { id: place.id };
    return {
      kind: place.kind,
      ...extra,
      name: place.name.trim(),
      region: shortText(place.region) ? place.region.trim() : '',
      country: shortText(place.country) ? place.country.trim() : '',
      countryCode,
      latitude: place.latitude,
      longitude: place.longitude,
      timeZone: place.timeZone,
    };
  }
  return null;
}

// "1.13° N, 104.05° E"
export function formatCoordinates(latitude, longitude) {
  const lat = `${Math.abs(latitude).toFixed(2)}° ${latitude < 0 ? 'S' : 'N'}`;
  const lon = `${Math.abs(longitude).toFixed(2)}° ${longitude < 0 ? 'W' : 'E'}`;
  return `${lat}, ${lon}`;
}

export function placeTitle(place) {
  return place.kind === 'location' ? LOCATION_NAME : place.name;
}

// The second line under the place name.
export function placeSubtitle(place) {
  if (place.kind === 'location') return formatCoordinates(place.latitude, place.longitude);
  return [place.region, place.country].filter(Boolean).join(', ');
}

// Short words for screen-reader announcements.
export function placeSpoken(place) {
  return place.kind === 'location'
    ? `your location, ${formatCoordinates(place.latitude, place.longitude)}`
    : [place.name, place.region].filter(Boolean).join(', ');
}
