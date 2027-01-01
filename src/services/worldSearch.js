// src/services/worldSearch.js
//
// Offline search over the world's cities as you type (an ARIA combobox in
// CitySearch.jsx). The places come from two bundled lists:
//   - src/data/worldCities.js: GeoNames cities15000 (CC BY 4.0),
//     population 50,000+ plus every capital, about 12,200 places in 243
//     countries, each with its country, region, time zone and a
//     population-rank bucket
//   - src/data/regions.js: Indonesia's 514 kabupaten/kota with Kemenag's
//     own coordinates and time zones, which stand in for Indonesia
// The module is loaded only when the search box is first used, and the
// search runs on the device: nothing typed is sent anywhere.

import { CITIES, COUNTRIES, COUNTRY_CODES, REGIONS, ZONES } from '../data/worldCities';
import { PROVINCES, REGIONS as KEMENAG_REGIONS } from '../data/regions';

const ZONES_ID = { 7: 'Asia/Jakarta', 8: 'Asia/Makassar', 9: 'Asia/Jayapura' };
// Population-rank buckets, biggest first, matching the generator's list;
// 'region' marks the Kemenag places, which beat plain cities on ties.
const POP_ORDER = ['1B+', '100M', '10M', '5M', '1M', '500k', '100k', '50k'];

// Words that describe a Kemenag region's kind rather than its name.
const TYPE_WORDS = new Set(['kota', 'kabupaten', 'kab', 'adm', 'administrasi']);

export function normalize(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stripTypeWords(normalized) {
  return normalized
    .split(' ')
    .filter((w) => w && !TYPE_WORDS.has(w))
    .join(' ');
}

// The 514 Kemenag regions, one searchable record each. The id stays the
// Kemenag number so a chosen region round-trips through storage.
export const KEMENAG_PLACES = Object.freeze(
  KEMENAG_REGIONS.map(([id, type, name, latitude, longitude, zone]) => {
    const region = PROVINCES[String(id).slice(0, 2)] ?? '';
    return Object.freeze({
      kind: 'region',
      id,
      name: `${type} ${name}`,
      region,
      country: 'Indonesia',
      countryCode: 'ID',
      latitude,
      longitude,
      timeZone: ZONES_ID[zone],
      population: 'region',
      key: stripTypeWords(normalize(name)),
      regionKey: normalize(region),
    });
  })
);

// The GeoNames cities, decoded from the compact rows:
//   [name, alt?, lat*100, lon*100, population bucket, country, region, zone]
// Rows keep the GeoNames order (grouped by country), which also makes the
// chunk compress well.
export const WORLD_PLACES = Object.freeze(
  CITIES.map((row) => {
    let i = 0;
    const name = row[i++];
    let alt = '';
    if (typeof row[i] === 'string') alt = row[i++];
    const latitude = row[i++] / 100;
    const longitude = row[i++] / 100;
    const population = POP_ORDER[row[i++]] ?? '';
    const countIdx = row[i++];
    const countryCode = COUNTRY_CODES[countIdx];
    const regionIndex = row[i++];
    const zoneIndex = row[i++];
    return Object.freeze({
      kind: 'city',
      id: name,
      name,
      alt,
      region: regionIndex >= 0 ? REGIONS[regionIndex] : '',
      country: COUNTRIES[countIdx] ?? '',
      countryCode,
      latitude,
      longitude,
      timeZone: ZONES[zoneIndex],
      population,
      key: normalize(name),
      altKey: alt ? normalize(alt) : '',
    });
  })
);

// What the app keeps of a search result.
export function toPlace(r) {
  return {
    kind: r.kind,
    id: r.id,
    name: r.name,
    region: r.region,
    country: r.country,
    countryCode: r.countryCode,
    latitude: r.latitude,
    longitude: r.longitude,
    timeZone: r.timeZone,
  };
}

function rank(r, q) {
  if (r.key === q) return 0;
  if (r.key.startsWith(q)) return 1;
  if (r.key.split(' ').some((w) => w.startsWith(q))) return 2;
  if (r.key.includes(q)) return 3;
  if (r.altKey === q || r.altKey.startsWith(q)) return 4;
  if (r.altKey.includes(q)) return 5;
  return -1;
}

function rankRegion(r, q) {
  if (r.key === q) return 0;
  if (r.key.startsWith(q)) return 1;
  if (r.key.split(' ').some((w) => w.startsWith(q))) return 2;
  if (r.key.includes(q)) return 3;
  if (r.regionKey === q || r.regionKey.split(' ').some((w) => w.startsWith(q))) return 4;
  return -1;
}

const popRank = (r) => (r.population === 'region' ? Number.MAX_SAFE_INTEGER : POP_ORDER.indexOf(r.population ?? ''));

// Best matches first: exact name, name prefix, word prefix, anywhere in
// the name, then the alternate name. Kemenag regions beat plain cities on
// ties for Indonesia, Kota beats Kabupaten, and bigger cities win.
export function searchPlaces(query, limit = 8) {
  const normalized = normalize(query);
  if (!normalized) return [];
  const words = normalized.split(' ').filter(Boolean);
  const wantType = words.includes('kota') ? 'Kota' : words.includes('kabupaten') || words.includes('kab') ? 'Kabupaten' : null;
  const q = stripTypeWords(normalized);
  if (!q) return [];

  const scored = [];
  for (const r of WORLD_PLACES) {
    const score = rank(r, q);
    if (score < 0) continue;
    scored.push({ r, score });
  }
  for (const r of KEMENAG_PLACES) {
    const score = rankRegion(r, q);
    if (score < 0) continue;
    scored.push({ r, score: score * 2 + (wantType && !r.name.startsWith(wantType) ? 1 : 0) });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      (a.r.kind === 'region' && b.r.kind === 'region' && a.r.name.startsWith('Kota') !== b.r.name.startsWith('Kota')
        ? a.r.name.startsWith('Kota')
          ? -1
          : 1
        : 0) ||
      popRank(a.r) - popRank(b.r) ||
      a.r.name.localeCompare(b.r.name)
  );
  return scored.slice(0, limit).map((s) => s.r);
}