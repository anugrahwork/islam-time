import { describe, expect, it } from 'vitest';
import { compassPoint, distanceToKaabaKm, qiblaBearing, turnFromNorth } from '../src/services/qibla';

// Independent check: the formula and Kaaba coordinates SIHAT (Kemenag) uses
// on its Arah Kiblat page, great-circle azimuth from true north.
const SIHAT_KAABA = { lat: 21.422487, lng: 39.826206 };
function sihatAzimuth(lat, lng) {
  const rad = (d) => (d * Math.PI) / 180;
  const c = rad(lat);
  const d = rad(SIHAT_KAABA.lat);
  const e = rad(SIHAT_KAABA.lng - lng);
  return (((Math.atan2(Math.sin(e), Math.cos(c) * Math.tan(d) - Math.sin(c) * Math.cos(e)) * 180) / Math.PI) + 360) % 360;
}

describe('Qibla bearing', () => {
  it('Kota Batam: 293.08° from true north (293° 04′ 46″)', () => {
    const bearing = qiblaBearing({ latitude: 1.12647, longitude: 104.05296 });
    expect(bearing).toBeCloseTo(293.08, 2);
    expect(Math.abs(bearing - sihatAzimuth(1.12647, 104.05296))).toBeLessThan(0.001);
  });

  it('Kota Administrasi Jakarta Pusat: 295.15° from true north (295° 08′ 51″)', () => {
    const bearing = qiblaBearing({ latitude: -6.17291, longitude: 106.8187 });
    expect(bearing).toBeCloseTo(295.15, 2);
    expect(Math.abs(bearing - sihatAzimuth(-6.17291, 106.8187))).toBeLessThan(0.001);
  });

  it('matches well-known bearings elsewhere', () => {
    expect(qiblaBearing({ latitude: 40.7128, longitude: -74.006 })).toBeCloseTo(58.48, 1); // New York
    expect(qiblaBearing({ latitude: 51.5074, longitude: -0.1278 })).toBeCloseTo(118.99, 1); // London
  });

  it('distance to the Kaaba', () => {
    expect(distanceToKaabaKm({ latitude: 1.12647, longitude: 104.05296 })).toBeCloseTo(7303, -1);
    expect(distanceToKaabaKm({ latitude: -6.17291, longitude: 106.8187 })).toBeCloseTo(7916, -1);
    expect(distanceToKaabaKm({ latitude: 21.4225241, longitude: 39.8261818 })).toBeCloseTo(0, 5);
  });

  it('words for the bearing', () => {
    expect(compassPoint(293.08)).toBe('west-northwest');
    expect(compassPoint(0)).toBe('north');
    expect(compassPoint(359)).toBe('north');
    expect(compassPoint(58.48)).toBe('east-northeast');
    const left = turnFromNorth(293.08);
    expect(left.direction).toBe('left');
    expect(left.degrees).toBeCloseTo(66.92, 10);
    const right = turnFromNorth(58.48);
    expect(right.direction).toBe('right');
    expect(right.degrees).toBeCloseTo(58.48, 10);
    expect(turnFromNorth(-90)).toEqual({ direction: 'left', degrees: 90 });
  });
});
