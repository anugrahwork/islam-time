// src/services/qibla.js
//
// Direction of the Kaaba from a place: the initial bearing of the shortest
// path over the Earth's surface (great circle), in degrees clockwise from
// true north. The bearing comes from the adhan library; the distance and
// the words are added here.

import { Coordinates, Qibla } from 'adhan';

// The Kaaba, as used by adhan. SIHAT (Kemenag) uses 21.422487, 39.826206;
// the bearings differ by less than 0.001° anywhere in Indonesia.
export const KAABA = Object.freeze({ latitude: 21.4225241, longitude: 39.8261818 });

const EARTH_RADIUS_KM = 6371.0088; // mean radius

const toRad = (deg) => (deg * Math.PI) / 180;

export function qiblaBearing({ latitude, longitude }) {
  return Qibla(new Coordinates(latitude, longitude));
}

// Great-circle distance to the Kaaba in kilometres (haversine).
export function distanceToKaabaKm({ latitude, longitude }) {
  const dLat = toRad(KAABA.latitude - latitude);
  const dLon = toRad(KAABA.longitude - longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(latitude)) * Math.cos(toRad(KAABA.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

const COMPASS_POINTS = [
  'north', 'north-northeast', 'northeast', 'east-northeast',
  'east', 'east-southeast', 'southeast', 'south-southeast',
  'south', 'south-southwest', 'southwest', 'west-southwest',
  'west', 'west-northwest', 'northwest', 'north-northwest',
];

// 292.9 -> "west-northwest"
export function compassPoint(bearing) {
  const index = Math.round((((bearing % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS_POINTS[index];
}

// How to turn from facing true north: { direction: 'left' | 'right', degrees }.
export function turnFromNorth(bearing) {
  const b = ((bearing % 360) + 360) % 360;
  return b > 180 ? { direction: 'left', degrees: 360 - b } : { direction: 'right', degrees: b };
}
