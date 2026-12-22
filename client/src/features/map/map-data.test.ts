import { mapQuerySchema } from '@gurihel/shared';
import { describe, expect, it } from 'vitest';
import { toBbox, toFeatures } from './map-data';

describe('map area', () => {
  it('makes an area the server accepts', () => {
    const bbox = toBbox({ bounds: [48.4, 8.3, 48.6, 8.5], zoom: 12 });
    expect(bbox).toBe('48.4000,8.3000,48.6000,8.5000');
    expect(mapQuerySchema.safeParse({ bbox, zoom: '12' }).success).toBe(true);
  });

  it.each([
    ['the whole world', [-200, -95, 200, 95]],
    ['an empty view', [48, 8, 48, 8]],
  ] as const)('sends no area for %s', (_name, bounds) => {
    expect(toBbox({ bounds: [...bounds], zoom: 1 })).toBeUndefined();
  });
});

it('turns pins and clusters into map features', () => {
  const center = { type: 'Point' as const, coordinates: [48.5, 8.4] as [number, number] };
  const { features } = toFeatures(
    {
      pins: [
        {
          code: 'GH-000130',
          category: 'house',
          priceMinor: 43500,
          currency: 'USD',
          cadence: 'month',
          publicLocation: center,
          approximate: false,
        },
      ],
      clusters: [{ count: 7, center }],
    },
    () => '$435',
  );
  expect(features.map((feature) => feature.properties)).toEqual([
    { code: 'GH-000130', label: '$435' },
    { count: 7, label: '7' },
  ]);
});
