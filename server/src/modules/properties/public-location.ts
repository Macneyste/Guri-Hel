import { createHmac } from 'node:crypto';
import type { Point, PrivacyMode } from '@gurihel/shared';

const MIN_METERS = 300;
const MAX_METERS = 800;
const METERS_PER_DEGREE = 111_195;

/**
 * The only point the public ever sees. Compute it once and store it: the offset comes from a
 * secret and the listing code, so repeated requests can never average out to the real place.
 */
export function publicLocation(
  exact: Point,
  mode: PrivacyMode,
  code: string,
  secret: string,
): Point {
  if (mode === 'exact') return exact;
  const digest = createHmac('sha256', secret).update(`public-location:v1:${code}`).digest();
  const unit = (offset: number) => digest.readUInt32BE(offset) / 2 ** 32;

  const angle = unit(0) * 2 * Math.PI;
  // The square root spreads points evenly over the ring instead of crowding its inner edge.
  const distance = Math.sqrt(MIN_METERS ** 2 + unit(4) * (MAX_METERS ** 2 - MIN_METERS ** 2));
  const [longitude, latitude] = exact.coordinates;
  const north = (distance * Math.cos(angle)) / METERS_PER_DEGREE;
  const east =
    (distance * Math.sin(angle)) / (METERS_PER_DEGREE * Math.cos((latitude * Math.PI) / 180));
  const round = (degrees: number) => Math.round(degrees * 1e5) / 1e5;
  return { type: 'Point', coordinates: [round(longitude + east), round(latitude + north)] };
}
