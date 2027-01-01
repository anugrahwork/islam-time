// scripts/fetch-world-cities.mjs
//
// Refreshes the bundled worldwide city list for the offline search:
//   - src/data/worldCities.js  the searchable places (GeoNames cities15000,
//     population >= 50,000 plus every capital and regional capital; cc0
//     Indonesia is excluded, its 514 kabupaten/kota with Kemenag's
//     coordinates take its place)
//   - src/data/countries.js    ISO 3166-1 alpha-2 code -> English name
//   - src/data/countryGrid.js  a 1°x1° grid of nearest-country labels so
//     "Use my location" can choose a calculation method offline
//
// Sources (on the GeoNames download server, CC BY 4.0):
//   https://download.geonames.org/export/dump/cities15000.zip
//   https://download.geonames.org/export/dump/countryInfo.txt
//   https://download.geonames.org/export/dump/admin1CodesASCII.txt
//
// GeoNames' licence requires attribution wherever the data is shown; the
// app's footer and README name it. The Kemenag regions come from
// src/data/regions.js, which scripts/fetch-kemenag.mjs refreshes.
//
// 7-Zip (C:\Program Files\7-Zip\7z.exe or on PATH) or `unzip` is needed to
// open the zip.

import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { PROVINCES, REGIONS } from '../src/data/regions.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = resolve(ROOT, 'src/data');
const CACHE_DIR = resolve(ROOT, 'node_modules/.geonames');

const CITIES_ZIP = 'https://download.geonames.org/export/dump/cities15000.zip';
const COUNTRY_INFO = 'https://download.geonames.org/export/dump/countryInfo.txt';
const ADMIN1 = 'https://download.geonames.org/export/dump/admin1CodesASCII.txt';

// Searchable place types: P is "populated place" in GeoNames. Keep every
// national capital (PPLC) regardless of size and all other populated places
// (including state and regional capitals) from 50,000 inhabitants. That is
// about 12,000 places in 243 countries — every country's main cities,
// capitals and regional seats included.
const MIN_POPULATION = 50000;
const ALWAYS_KEEP = new Set(['PPLC']);

// Population-rank buckets for the second line of a search result.
const POP_BUCKETS = [
  [1_000_000_000, '1B+'],
  [100_000_000, '100M'],
  [10_000_000, '10M'],
  [5_000_000, '5M'],
  [1_000_000, '1M'],
  [500_000, '500k'],
  [100_000, '100k'],
  [50_000, '50k'],
];

// A few cities whose well-known spellings differ from the primary GeoNames
// name; the override becomes the preferred alternate so both spellings
// find them: Mecca/Makkah, Peking/Beijing, München/Munich.
const PREFERRED_ALT = Object.freeze({
  Makkah: 'Mecca',
  Beijing: 'Peking',
  Munich: 'München',
});

async function download(url, out, { retries = 3 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      await mkdir(dirname(out), { recursive: true });
      await writeFile(out, new Uint8Array(await response.arrayBuffer()));
      return;
    } catch (error) {
      if (attempt > retries) throw error;
      console.warn(`download of ${url} failed (${error.message}); retrying (${attempt}/${retries})`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

async function extract(zipPath, outDir) {
  await mkdir(outDir, { recursive: true });
  const sevenZip =
    process.env.SEVENZIP ||
    (await stat('C:/Program Files/7-Zip/7z.exe').then((s) => (s.isFile() ? 'C:/Program Files/7-Zip/7z.exe' : null)).catch(() => null));
  if (sevenZip) {
    const { status } = await run(sevenZip, ['x', zipPath, '-o' + outDir, '-y']);
    if (status === 0) return;
    throw new Error('7-Zip failed to extract the GeoNames zip');
  }
  const { status } = await run('unzip', ['-o', zipPath, '-d', outDir]);
  if (status !== 0) throw new Error('Extraction failed: install 7-Zip or unzip');
}

function run(command, args) {
  return new Promise((resolveRun) => {
    const child = spawn(command, args, { stdio: 'ignore' });
    child.on('exit', (code) => resolveRun({ status: code }));
    child.on('error', () => resolveRun({ status: -1 }));
  });
}

const parseTsv = (text) =>
  text
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('\t'));

// A small "country index" record used both for the grid and for the
// automatic-method country lookup: { code, name, latitude, longitude }.
function buildCountryList(countryRows) {
  const countries = new Map();
  for (const row of countryRows) {
    const [iso, , , , name] = row;
    if (!iso || !name) continue;
    countries.set(iso, { code: iso, name });
  }
  return countries;
}

const ZONES = { 7: 'Asia/Jakarta', 8: 'Asia/Makassar', 9: 'Asia/Jayapura' };

// The 514 Kemenag regions, in the same shape as a GeoNames city (country
// code, region name, coordinates, time zone), for the country grid.
function kemenagPlaces() {
  const out = [];
  for (const [id, type, name, latitude, longitude, zone] of REGIONS) {
    out.push({
      id: `id-${id}`,
      name: `${type} ${name}`,
      country: 'ID',
      region: PROVINCES[String(id).slice(0, 2)] ?? '',
      latitude: Number(latitude),
      longitude: Number(longitude),
      timeZone: ZONES[zone],
    });
  }
  return out;
}

const COS_CACHE = new Map();
const degrees = (lat, lon, lat2, lon2) => {
  const dLat = lat2 - lat;
  const dLon = (lon2 - lon) * Math.cos(((lat + lat2) / 2) * (Math.PI / 180));
  return Math.hypot(dLat, dLon);
};

// For every 1°x1° cell (180 rows of latitude, 360 columns of longitude),
// the nearest city decides the country stored there. Empty cells expand
// outward until the nearest city is found, so ocean and uninhabited cells
// still get a sensible country for the automatic method.
function buildCountryGrid(places, countries) {
  const ROWS = 180;
  const COLS = 360;
  const cell = new Map(); // key latIdx*360+lonIdx -> array of place indices
  for (let i = 0; i < places.length; i++) {
    const p = places[i];
    const latIdx = Math.max(0, Math.min(ROWS - 1, Math.floor(p.latitude + 90)));
    const lonIdx = ((Math.floor(p.longitude + 180) % COLS) + COLS) % COLS;
    const key = latIdx * COLS + lonIdx;
    if (!cell.has(key)) cell.set(key, []);
    cell.get(key).push(i);
  }
  const codes = new Map();
  let nextCode = 0;
  const codeOf = (iso) => {
    if (!codes.has(iso)) codes.set(iso, nextCode++);
    return codes.get(iso);
  };
  for (const iso of countries.keys()) codeOf(iso);

  const out = new Int16Array(ROWS * COLS);
  const findNearest = (latIdx, lonIdx) => {
    const centerLat = latIdx - 90 + 0.5;
    const centerLon = lonIdx - 180 + 0.5;
    if (cell.has(latIdx * COLS + lonIdx)) {
      let best = Infinity;
      let bestI = -1;
      for (const i of cell.get(latIdx * COLS + lonIdx)) {
        const d = degrees(centerLat, centerLon, places[i].latitude, places[i].longitude);
        if (d < best) {
          best = d;
          bestI = i;
        }
      }
      return places[bestI].country;
    }
    let best = Infinity;
    let bestCountry = null;
    for (let radius = 1; radius <= 180 && radius * 111 <= best * 1.25; radius++) {
      for (let dLat = -radius; dLat <= radius; dLat++) {
        const lat = latIdx + dLat;
        if (lat < 0 || lat >= ROWS) continue;
        const colsAtLat = COLS; // ring may wrap
        const latBucket = lat * COLS;
        const cols = [];
        if (dLat === -radius || dLat === radius) {
          for (let dLon = -radius; dLon <= radius; dLon++) cols.push((((lonIdx + dLon) % colsAtLat) + colsAtLat) % colsAtLat);
        } else {
          cols.push(((lonIdx - radius) % colsAtLat + colsAtLat) % colsAtLat, ((lonIdx + radius) % colsAtLat + colsAtLat) % colsAtLat);
        }
        for (const c of cols) {
          const bucket = cell.get(latBucket + c);
          if (!bucket) continue;
          for (const i of bucket) {
            const d = degrees(centerLat, centerLon, places[i].latitude, places[i].longitude);
            if (d < best) {
              best = d;
              bestCountry = places[i].country;
            }
          }
        }
      }
    }
    return bestCountry;
  };

  for (let latIdx = 0; latIdx < ROWS; latIdx++) {
    for (let lonIdx = 0; lonIdx < COLS; lonIdx++) {
      const iso = findNearest(latIdx, lonIdx);
      out[latIdx * COLS + lonIdx] = iso ? codeOf(iso) : 0;
    }
  }

  // Run-length encode [length, codeIndex, ...] so the module stays small.
  const codeList = [...codes.entries()].sort((a, b) => a[1] - b[1]).map(([iso]) => iso);
  const runs = [];
  let runLength = 0;
  let runCode = -1;
  for (let i = 0; i < out.length; i++) {
    if (out[i] === runCode) {
      runLength++;
    } else {
      if (runCode !== -1) {
        runs.push(runLength, runCode);
      }
      runCode = out[i];
      runLength = 1;
    }
  }
  runs.push(runLength, runCode);
  return { codeList, runs };
}

const main = async () => {
  await mkdir(CACHE_DIR, { recursive: true });
  const zipPath = resolve(CACHE_DIR, 'cities15000.zip');
  const citiesTxt = resolve(CACHE_DIR, 'cities15000.txt');
  const countryTxt = resolve(CACHE_DIR, 'countryInfo.txt');
  const admin1Txt = resolve(CACHE_DIR, 'admin1CodesASCII.txt');
  await download(CITIES_ZIP, zipPath);
  await download(COUNTRY_INFO, countryTxt);
  await download(ADMIN1, admin1Txt);
  await extract(zipPath, CACHE_DIR);

  const cityRows = parseTsv(await readFile(citiesTxt, 'utf8'));
  const countryRows = parseTsv(await readFile(countryTxt, 'utf8'));
  const admin1Rows = parseTsv(await readFile(admin1Txt, 'utf8'));
  const countries = buildCountryList(countryRows);
  const countryNames = new Map();
  for (const [iso, c] of countries) countryNames.set(iso, c.name);

  // GeoNames GeoNames: id name asciiname alternatenames lat lon class code
  // country cc2 admin1 admin2 admin3 admin4 population elevation dem tz mod
  const keep = [];
  const admin1Names = new Map();
  for (const row of admin1Rows) {
    const [code, name] = row;
    if (code && name) admin1Names.set(code, name);
  }
  for (const row of cityRows) {
    const [geonameid, name, asciiname, alternates, lat, lon, fclass, fcode, country, , admin1, , , , population] = row;
    if (fclass !== 'P') continue;
    if (country === 'ID') continue; // the Kemenag regions stand in for Indonesia
    if (!countries.has(country)) continue;
    const pop = Number(population) || 0;
    const isCapital = ALWAYS_KEEP.has(fcode);
    if (!isCapital && (Number.isNaN(pop) || pop < MIN_POPULATION)) continue;
    const latN = Number(lat);
    const lonN = Number(lon);
    if (Number.isNaN(latN) || Number.isNaN(lonN)) continue;
    const regionName = admin1Names.get(`${country}.${admin1}`) ?? admin1;
    keep.push({
      id: Number(geonameid),
      name: asciiname || name,
      displayName: name,
      alternates,
      fcode,
      latitude: latN,
      longitude: lonN,
      country,
      region: regionName || null,
      regionCode: admin1,
      population: pop,
      timeZone: row[17],
    });
  }
  // Keep the file's order: cities15000 is already grouped by country, so
  // repeated country/region/time-zone indexes stay adjacent and the chunk
  // compresses well.
  const keepOrdered = keep;

  const regions = kemenagPlaces();
  const gridPlaces = [...keepOrdered.map((p) => ({ country: p.country, latitude: p.latitude, longitude: p.longitude })), ...regions.map((p) => ({ country: p.country, latitude: p.latitude, longitude: p.longitude }))];
  const { codeList, runs } = buildCountryGrid(gridPlaces, countries);

  // Normalized search keys: ASCII folded, lower case, no punctuation.
  const normalize = (text) =>
    String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const countryIdx = new Map();
  for (const [iso] of countries) countryIdx.set(iso, countryIdx.size);
  const regionIdx = new Map();
  const regionNames = [];
  for (const p of keepOrdered) {
    if (!p.region) continue;
    const key = `${p.country}.${p.regionCode}`;
    if (!regionIdx.has(key)) {
      regionIdx.set(key, regionNames.length);
      regionNames.push(p.region);
    }
  }
  const tzIdx = new Map();
  const cityLines = [];
  for (const p of keepOrdered) {
    const countIdx = countryIdx.get(p.country);
    const regKey = `${p.country}.${p.regionCode}`;
    const regIx = regionIdx.has(regKey) ? regionIdx.get(regKey) : -1;
    const tzIx = tzIdx.has(p.timeZone) ? tzIdx.get(p.timeZone) : (tzIdx.set(p.timeZone, tzIdx.size), tzIdx.size - 1);
    // Alternate names: one short, searchable alternate per city — a curated
    // preferred spelling if the city has one, else the city's own script
    // name (so "مكة" finds Makkah), else the first short Latin alternate
    // (enough for "Makkah"-style and translated-city searches, e.g. "Peking").
    const alts = [];
    const seen = new Set([normalize(p.name)]);
    const preferred = PREFERRED_ALT[p.name];
    const candidates = [];
    for (const candidate of p.alternates.split(',')) {
      const c = String(candidate).trim();
      // Airport and other all-caps abbreviation codes (BJS, LIM, …) are
      // not names people search for.
      if (!c || c.length > 12 || c.length < 2 || !/^[\x20-\x7e]+$/.test(c) || /^[A-Z]{2,5}$/.test(c)) continue;
      candidates.push(c);
    }
    let chosen = preferred ?? null;
    if (!chosen) {
      const unicodeName = p.displayName !== p.name && /[^\x20-\x7e]/.test(p.displayName) ? p.displayName : null;
      if (unicodeName) chosen = unicodeName;
    }
    if (!chosen) chosen = candidates[0] ?? null;
    if (chosen) {
      const key = normalize(chosen);
      if (key && !seen.has(key)) alts.push(chosen);
    }
    const altField = alts.length ? `,${JSON.stringify(alts[0])}` : '';
    const bucket = POP_BUCKETS.findIndex(([min]) => p.population >= min);
    // Below every bucket (tiny capitals) or missing population: smallest bucket.
    const bucketIndex = bucket === -1 ? POP_BUCKETS.length - 1 : bucket;
    cityLines.push(
      `[${JSON.stringify(p.name)}${altField},${Math.round(p.latitude * 100)},${Math.round(p.longitude * 100)},${bucketIndex},${countIdx},${regIx},${tzIx}],`
    );
  }
  const cityList = [...tzIdx.keys()];
  const countryList = [...countries.keys()];

  const header = `// Generated by scripts/fetch-world-cities.mjs from the GeoNames
// cities15000 dataset (CC BY 4.0, https://www.geonames.org; see README "Sources
// and licenses"), population >= 50,000 plus every national capital.
// Indonesia's cities are left out: the 514 Kemenag regions
// (src/data/regions.js) stand in for it with Kemenag's coordinates.
// Do not edit by hand.

`;

  const cityBody = [
    `${header}export const CITIES = [`,
    ...cityLines,
    '];',
    '',
    `// Keys: 0th entry is the name, '|'-separated alternates (max 2).`,
    `export const COUNTRIES = [${countryList.map((c) => JSON.stringify(countryNames.get(c))).join(',')}];`,
    `export const COUNTRY_CODES = [${countryList.map((c) => JSON.stringify(c)).join(',')}];`,
    `export const REGIONS = [${regionNames.map((r) => JSON.stringify(r)).join(',')}];`,
    `export const ZONES = [${cityList.map((z) => JSON.stringify(z)).join(',')}];`,
    '',
    `export const CITY_COUNT = ${cityLines.length};`,
    '// per city: [geonameid, name, alternates, lat*100, lon*100, population bucket, country, region, timeZone]',
  ].join('\n');
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(resolve(DATA_DIR, 'worldCities.js'), cityBody + '\n');
  await writeFile(
    resolve(DATA_DIR, 'countries.js'),
    `${header}export const COUNTRY_NAMES = [\n${[...countries.entries()]
      .map(([iso, c]) => `  [${JSON.stringify(iso)},${JSON.stringify(c.name)}],`)
      .join('\n')}\n];\n`
  );

  // The grid of country labels. RLE runs of [length, codeIndex]; COUNTRY_GRID_CODES
  // maps codeIndex -> ISO code. Rows are 1° of latitude (idx 0 = 90°S..89°S),
  // 360 columns of 1° longitude (idx 0 = 180°W..179°W).
  const gridBody = `${header}export const COUNTRY_CODES = [${codeList.map((c) => JSON.stringify(c)).join(',')}];
export const COUNTRY_GRID = new Int16Array(${JSON.stringify(runs)});
export const GRID_ROWS = 180;
export const GRID_COLS = 360;
`;
  await writeFile(resolve(DATA_DIR, 'countryGrid.js'), gridBody);

  const fileSize = async (path) => {
    const { size } = await stat(path);
    return size;
  };
  const cityGz = gzipSync(await readFile(resolve(DATA_DIR, 'worldCities.js'))).length;
  const gridRaw = await readFile(resolve(DATA_DIR, 'countryGrid.js'));
  const gridGz = gzipSync(gridRaw).length;
  const countryGz = gzipSync(await readFile(resolve(DATA_DIR, 'countries.js'))).length;

  const countryCount = new Set(keepOrdered.map((p) => p.country)).size;
  const capitalCount = keepOrdered.filter((p) => /^(PPLC|PPLA|PPLA2|PPLA3)$/.test(p.fcode ?? '')).length;
  console.log(`cities kept: ${keepOrdered.length} (of ${cityRows.length}) in ${countryCount} countries; capitals/regional seats ${capitalCount}`);
  console.log(`worldCities.js raw ${await fileSize(resolve(DATA_DIR, 'worldCities.js'))} B, gzip ${cityGz} B`);
  console.log(`countries.js raw ${await fileSize(resolve(DATA_DIR, 'countries.js'))} B, gzip ${countryGz} B`);
  console.log(`countryGrid.js raw ${gridRaw.length} B, gzip ${gridGz} B, ${codeList.length} countries in grid`);
  await rm(CACHE_DIR, { recursive: true, force: true });
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});