import { model, Schema, type InferSchemaType, type Types } from 'mongoose';

const localizedSchema = new Schema(
  { so: { type: String, required: true }, en: { type: String, required: true } },
  { _id: false },
);
export const localized = { type: localizedSchema, required: true } as const;

/** GeoJSON, always [longitude, latitude]. */
export const pointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: ([longitude, latitude, ...rest]: number[]) =>
          rest.length === 0 && isInSupportedRegion(longitude, latitude),
        message: 'The point is outside the supported region.',
      },
    },
  },
  { _id: false },
);

/** A box around Somalia and Somaliland. */
export function isInSupportedRegion(longitude?: number, latitude?: number): boolean {
  if (longitude === undefined || latitude === undefined) return false;
  return longitude >= 40.9 && longitude <= 51.7 && latitude >= -1.8 && latitude <= 12.1;
}

const citySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: localized,
    aliases: { type: [String], default: [] },
    center: { type: pointSchema, required: true },
  },
  { timestamps: true },
);
export type CityRecord = InferSchemaType<typeof citySchema> & { _id: Types.ObjectId };
export const CityModel = model('City', citySchema);

const districtSchema = new Schema(
  {
    city: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    slug: { type: String, required: true },
    name: localized,
    center: { type: pointSchema },
  },
  { timestamps: true },
);
districtSchema.index({ city: 1, slug: 1 }, { unique: true });
export type DistrictRecord = InferSchemaType<typeof districtSchema> & { _id: Types.ObjectId };
export const DistrictModel = model('District', districtSchema);
