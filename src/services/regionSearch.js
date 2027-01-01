// src/services/regionSearch.js
//
// Offline search over Indonesia's 514 kabupaten/kota (src/data/regions.js).
// No geocoding service is involved: what is typed never leaves the device.
// The app loads this module only when the search box is first used.

import { PROVINCES, REGIONS } from '../data/regions';

const ZONES = { 7: 'Asia/Jakarta', 8: 'Asia/Makassar', 9: 'Asia/Jayapura' };

// Words that describe the kind of region rather than its name.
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

export const ALL_REGIONS = Object.freeze(
  REGIONS.map(([id, type, name, latitude, longitude, zone]) => {
    const region = PROVINCES[String(id).slice(0, 2)] ?? '';
    return Object.freeze({
      kind: 'region',
      id,
      name: `${type} ${name}`,
      region,
      country: 'Indonesia',
      latitude,
      longitude,
      timeZone: ZONES[zone],
      type,
      key: stripTypeWords(normalize(name)),
      regionKey: normalize(region),
    });
  })
);

// What the app keeps of a search result.
export function toPlace(r) {
  return {
    kind: 'region',
    id: r.id,
    name: r.name,
    region: r.region,
    country: r.country,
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
  if (r.regionKey.split(' ').some((w) => w.startsWith(q)) || r.regionKey === q) return 4;
  return -1;
}

// Best matches first: exact name, name prefix, word prefix, anywhere in the
// name, then the province. Kota before Kabupaten on ties ("bogor").
export function searchRegions(query, limit = 8) {
  const normalized = normalize(query);
  const words = normalized.split(' ').filter(Boolean);
  const wantType = words.includes('kota') ? 'Kota' : words.includes('kabupaten') || words.includes('kab') ? 'Kabupaten' : null;
  const q = stripTypeWords(normalized);
  if (!q) return [];
  const scored = [];
  for (const r of ALL_REGIONS) {
    const score = rank(r, q);
    if (score < 0) continue;
    scored.push({ r, score: score * 2 + (wantType && r.type !== wantType ? 1 : 0) });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      (a.r.type === b.r.type ? 0 : a.r.type === 'Kota' ? -1 : 1) ||
      a.r.name.localeCompare(b.r.name)
  );
  return scored.slice(0, limit).map((s) => s.r);
}
