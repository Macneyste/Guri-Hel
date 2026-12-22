import type { Point } from '@gurihel/shared';
import { describe, expect, it } from 'vitest';
import { publicLocation } from './public-location.js';

const home: Point = { type: 'Point', coordinates: [48.48321, 8.40234] };
const secret = 'test-secret-that-is-long-enough-000';

function meters(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const [lon1, lat1] = a.coordinates;
  const [lon2, lat2] = b.coordinates;
  const h =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

describe('publicLocation', () => {
  it('moves every restricted listing between 300 and 800 meters', () => {
    for (let index = 0; index < 2_000; index++) {
      const code = `GH-${String(index).padStart(6, '0')}`;
      const distance = meters(home, publicLocation(home, 'approximate', code, secret));
      expect(distance).toBeGreaterThan(298);
      expect(distance).toBeLessThan(802);
    }
  });

  it('is stable for one listing and depends on the secret', () => {
    const point = publicLocation(home, 'after_viewing', 'GH-000001', secret);
    expect(publicLocation(home, 'after_viewing', 'GH-000001', secret)).toEqual(point);
    expect(publicLocation(home, 'after_viewing', 'GH-000001', `${secret}x`)).not.toEqual(point);
  });

  it('keeps an exact listing where it is', () => {
    expect(publicLocation(home, 'exact', 'GH-000001', secret)).toEqual(home);
  });
});
