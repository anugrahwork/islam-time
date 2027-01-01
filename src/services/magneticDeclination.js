// src/services/magneticDeclination.js
//
// Magnetic declination from the World Magnetic Model 2025 (WMM2025), the
// official model of the US NGA and the UK DGC, developed by NOAA NCEI and
// the British Geological Survey. The compass needs it to turn a phone's
// magnetic heading into a true-north heading.
//
// This is a faithful port of the official NOAA C library (GeomagnetismLibrary.c,
// spherical harmonic synthesis to degree 12, Schmidt semi-normalized
// associated Legendre functions) with the coefficients from the official
// WMM2025.COF (header "2025.0 WMM-2025 11/13/2024"). It reproduces the 100
// official test values printed to 6 decimals (declination within 0.005°)
// and the 12 published rounded test values; tests/magneticDeclination.test.js
// checks all 112 against this file, which is byte-identical to the file in
// tests/fixtures/wmm2025/WMM2025.COF (public domain, US government work).
//
// The model is valid from 2025.0 to 2030.0; dates outside are clamped to
// that range (the official software does the same with a warning).
//
// Units: kilometres, degrees, nanotesla. Altitude is above the WGS84
// ellipsoid; phones sit at ~0 km above it, so the compass passes 0.

import {
  WMM2025_EPOCH,
  WMM2025_H,
  WMM2025_HDOT,
  WMM2025_MAX_DEGREE,
  WMM2025_G,
  WMM2025_GDOT,
  WMM2025_VALID_UNTIL,
} from '../data/wmm2025';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

// WGS84 reference ellipsoid, as the official library defines it.
const WGS84 = Object.freeze({
  a: 6378.137, // semi-major axis, km
  b: 6356.7523142, // semi-minor axis, km
  re: 6371.2, // mean radius, km
  epssq: 1 - (6356.7523142 * 6356.7523142) / (6378.137 * 6378.137), // first eccentricity squared
});

const { a, re, epssq } = WGS84;

const NUM_TERMS = ((WMM2025_MAX_DEGREE + 1) * (WMM2025_MAX_DEGREE + 2)) / 2; // 91

// The device's calendar date as a decimal year (NOAA's MAG_DateToYear).
export function decimalYear(date = new Date()) {
  const year = date.getFullYear();
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const monthDays = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const month = date.getMonth() + 1;
  const day = date.getDate();
  let total = day;
  for (let i = 1; i < month; i++) total += monthDays[i];
  return year + (total - 1) / (365 + (leap ? 1 : 0));
}

// Geodetic -> geocentric coordinates of the official library, in radians
// and kilometres.
function geodeticToSpherical(latDeg, lonDeg, altitudeKm) {
  const phi = latDeg * DEG2RAD;
  const cosLat = Math.cos(phi);
  const sinLat = Math.sin(phi);
  const rc = a / Math.sqrt(1 - epssq * sinLat * sinLat);
  const xp = (rc + altitudeKm) * cosLat;
  const zp = (rc * (1 - epssq) + altitudeKm) * sinLat;
  const r = Math.sqrt(xp * xp + zp * zp);
  return { radius: r, phig: Math.asin(zp / r), lambda: lonDeg * DEG2RAD, phi };
}

// Schmidt semi-normalized associated Legendre functions (MAG_PcupLow)
// evaluated at x = sin(geocentric latitude). P and dP are flat arrays
// indexed n*(n+1)/2 + m.
function legendre(sinPhi, nMax) {
  const size = NUM_TERMS;
  const P = new Float64Array(size);
  const dP = new Float64Array(size);
  const z = Math.sqrt((1 - sinPhi) * (1 + sinPhi));
  P[0] = 1.0;
  dP[0] = 0.0;
  for (let n = 1; n <= nMax; n++) {
    for (let m = 0; m <= n; m++) {
      const index = (n * (n + 1)) / 2 + m;
      if (n === m) {
        const index1 = ((n - 1) * n) / 2 + m - 1;
        P[index] = z * P[index1];
        dP[index] = z * dP[index1] + sinPhi * P[index1];
      } else if (n === 1 && m === 0) {
        const index1 = 0;
        P[index] = sinPhi * P[index1];
        dP[index] = sinPhi * dP[index1] - z * P[index1];
      } else {
        const index1 = ((n - 2) * (n - 1)) / 2 + m;
        const index2 = ((n - 1) * n) / 2 + m;
        if (m > n - 2) {
          P[index] = sinPhi * P[index2];
          dP[index] = sinPhi * dP[index2] - z * P[index2];
        } else {
          const k = ((n - 1) * (n - 1) - m * m) / ((2 * n - 1) * (2 * n - 3));
          P[index] = sinPhi * P[index2] - k * P[index1];
          dP[index] = sinPhi * dP[index2] - z * P[index2] - k * dP[index1];
        }
      }
    }
  }
  // The ratio between the Schmidt quasi-normalized and the Gauss-normalized
  // functions, applied to both P and the latitude derivative (whose sign is
  // flipped because the official code takes the derivative with respect to
  // latitude rather than colatitude).
  const s = new Float64Array(size);
  s[0] = 1.0;
  for (let n = 1; n <= nMax; n++) {
    let index = (n * (n + 1)) / 2;
    const index1 = ((n - 1) * n) / 2;
    s[index] = (s[index1] * (2 * n - 1)) / n;
    for (let m = 1; m <= n; m++) {
      index = (n * (n + 1)) / 2 + m;
      const prev = (n * (n + 1)) / 2 + m - 1;
      s[index] = s[prev] * Math.sqrt(((n - m + 1) * (m === 1 ? 2 : 1)) / (n + m));
    }
  }
  for (let n = 1; n <= nMax; n++) {
    for (let m = 0; m <= n; m++) {
      const index = (n * (n + 1)) / 2 + m;
      P[index] *= s[index];
      dP[index] = -dP[index] * s[index];
    }
  }
  return { P, dP, z };
}

// Spherical harmonic variables of the official library: (a/r)^(n+2),
// cos(m lambda) and sin(m lambda).
function sphericalVariables(radius, lambda, nMax) {
  const ratio = re / radius;
  const RRP = new Float64Array(nMax + 1);
  RRP[0] = ratio * ratio;
  for (let n = 1; n <= nMax; n++) RRP[n] = RRP[n - 1] * ratio;
  const cosLambda = Math.cos(lambda);
  const sinLambda = Math.sin(lambda);
  const cml = new Float64Array(nMax + 1);
  const sml = new Float64Array(nMax + 1);
  cml[0] = 1;
  sml[0] = 0;
  cml[1] = cosLambda;
  sml[1] = sinLambda;
  for (let m = 2; m <= nMax; m++) {
    cml[m] = cml[m - 1] * cosLambda - sml[m - 1] * sinLambda;
    sml[m] = cml[m - 1] * sinLambda + sml[m - 1] * cosLambda;
  }
  return { RRP, cml, sml };
}

// The spherical-harmonic sums for one set of coefficients (main field or
// secular variation), rotated to geodetic X (north), Y (east), Z (down)
// components in nanotesla.
function summedField(coeffG, coeffH, P, dP, sph, phig, phi, cosPhi, sinPhi) {
  const nMax = WMM2025_MAX_DEGREE;
  let Bx = 0;
  let By = 0;
  let Bz = 0;
  for (let n = 1; n <= nMax; n++) {
    for (let m = 0; m <= n; m++) {
      const index = (n * (n + 1)) / 2 + m;
      const g = coeffG[index];
      const h = coeffH[index];
      const gCos = g * sph.cml[m] + h * sph.sml[m];
      Bz -= sph.RRP[n] * gCos * (n + 1) * P[index];
      By += sph.RRP[n] * (g * sph.sml[m] - h * sph.cml[m]) * m * P[index];
      Bx -= sph.RRP[n] * gCos * dP[index];
    }
  }
  if (Math.abs(cosPhi) > 1e-10) {
    By /= cosPhi;
  } else {
    // Exactly at a geographic pole: only the m = 1 terms contribute to By
    // (MAG_SummationSpecial). p0/p1/p2 walk the P(1,n) recurrence.
    By = 0;
    let p0 = 1;
    let p1 = 1;
    let s1 = 1;
    for (let n = 1; n <= nMax; n++) {
      const s2 = (s1 * (2 * n - 1)) / n;
      const s3 = s2 * Math.sqrt((2 * n) / (n + 1));
      s1 = s2;
      let PcupS;
      if (n === 1) {
        PcupS = p0;
      } else {
        const k = ((n - 1) * (n - 1) - 1) / ((2 * n - 1) * (2 * n - 3));
        PcupS = sinPhi * p1 - k * p0;
        p0 = p1;
        p1 = PcupS;
      }
      const index = (n * (n + 1)) / 2 + 1;
      By += sph.RRP[n] * (coeffG[index] * sph.sml[1] - coeffH[index] * sph.cml[1]) * PcupS * s3;
    }
  }
  // Rotate from geocentric to geodetic (MAG_RotateMagneticVector).
  const Psi = phig - phi;
  const BzG = Bx * Math.sin(Psi) + Bz * Math.cos(Psi);
  const BxG = Bx * Math.cos(Psi) - Bz * Math.sin(Psi);
  return { X: BxG, Y: By, Z: BzG };
}

// All seven magnetic elements and their yearly rates at a point, from the
// official algorithm. JSON-safe plain numbers. Pass a Date as `date`, or an
// exact decimal year as `decimalYear` (the official test files use exact
// decimal years such as 2027.5, which no calendar date represents exactly).
export function magneticElements(latitude, longitude, { altitudeKm = 0, date = new Date(), decimalYear: givenYear } = {}) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  const decimal = Math.min(Math.max(givenYear ?? decimalYear(date), WMM2025_EPOCH), WMM2025_VALID_UNTIL);
  const dt = decimal - WMM2025_EPOCH;

  const spherical = geodeticToSpherical(lat, lon, altitudeKm);
  const { radius, phig, lambda, phi } = spherical;
  const sinPhi = Math.sin(phig);
  const cosPhi = Math.cos(phig);
  const { P, dP } = legendre(sinPhi, WMM2025_MAX_DEGREE);
  const sph = sphericalVariables(radius, lambda, WMM2025_MAX_DEGREE);

  const size = NUM_TERMS;
  const g = new Float64Array(size);
  const h = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    g[i] = WMM2025_G[i] + dt * WMM2025_GDOT[i];
    h[i] = WMM2025_H[i] + dt * WMM2025_HDOT[i];
  }

  const field = summedField(g, h, P, dP, sph, phig, phi, cosPhi, sinPhi);
  const rate = summedField(WMM2025_GDOT, WMM2025_HDOT, P, dP, sph, phig, phi, cosPhi, sinPhi);

  const { X, Y, Z } = field;
  const H = Math.sqrt(X * X + Y * Y);
  const F = Math.sqrt(H * H + Z * Z);
  const declination = RAD2DEG * Math.atan2(Y, X);
  const inclination = RAD2DEG * Math.atan2(Z, H);

  const { X: Xd, Y: Yd, Z: Zd } = rate;
  const Hd = (X * Xd + Y * Yd) / H;
  const Fd = (X * Xd + Y * Yd + Z * Zd) / F;
  const declinationRate = (RAD2DEG * (X * Yd - Y * Xd)) / (H * H);
  const inclinationRate = (RAD2DEG * (H * Zd - Z * Hd)) / (F * F);

  return {
    declination,
    inclination,
    X,
    Y,
    Z,
    H,
    F,
    declinationRate,
    inclinationRate,
    xRate: Xd,
    yRate: Yd,
    zRate: Zd,
    hRate: Hd,
    fRate: Fd,
  };
}

// The angle between true north and magnetic north at a point, in degrees,
// positive east of north. Add it to a magnetic heading to get a true one.
export function magneticDeclination(latitude, longitude, options = {}) {
  return magneticElements(latitude, longitude, options).declination;
}