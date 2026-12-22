import type { District, MapResponse, Pin } from '@gurihel/shared';

/** The same limit as the server: a wider view is sent without an area. */
const MAX_DEGREES = 30;

export interface Camera {
  bounds: [west: number, south: number, east: number, north: number];
  zoom: number;
}

/** "west,south,east,north", or nothing when the view is too wide to be a search area. */
export function toBbox({ bounds }: Camera): string | undefined {
  const [west, south, east, north] = bounds;
  const area = [
    Math.max(west, -180),
    Math.max(south, -90),
    Math.min(east, 180),
    Math.min(north, 90),
  ] as const;
  const width = area[2] - area[0];
  const height = area[3] - area[1];
  if (width <= 0 || height <= 0 || width > MAX_DEGREES || height > MAX_DEGREES) return undefined;
  // Four decimals are about eleven metres, and always print without an exponent.
  return area.map((degrees) => degrees.toFixed(4)).join(',');
}

export function toFeatures(data: MapResponse['data'] | undefined, label: (pin: Pin) => string) {
  return {
    type: 'FeatureCollection' as const,
    features: [
      ...(data?.pins ?? []).map((pin) => ({
        type: 'Feature' as const,
        geometry: pin.publicLocation,
        properties: { code: pin.code, label: label(pin) },
      })),
      ...(data?.clusters ?? []).map((cluster) => ({
        type: 'Feature' as const,
        geometry: cluster.center,
        properties: { count: cluster.count, label: String(cluster.count) },
      })),
    ],
  };
}
export type MapFeatures = ReturnType<typeof toFeatures>;

export const toAreas = (
  districts: District[] | undefined,
  label: (district: District) => string,
) => ({
  type: 'FeatureCollection' as const,
  features: (districts ?? []).flatMap((district) =>
    district.center
      ? [
          {
            type: 'Feature' as const,
            geometry: district.center,
            properties: { label: label(district) },
          },
        ]
      : [],
  ),
});
export type MapAreas = ReturnType<typeof toAreas>;
