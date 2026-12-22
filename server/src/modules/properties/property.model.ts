import {
  CADENCES,
  CATEGORIES,
  LISTING_STATUSES,
  PRIVACY_MODES,
  TRANSACTIONS,
} from '@gurihel/shared';
import { model, Schema, type InferSchemaType, type Types } from 'mongoose';
import { localized, pointSchema } from '../locations/location.models.js';

const whole = { validator: Number.isSafeInteger, message: 'Must be a whole number.' };
const count = { type: Number, min: 0, validate: whole };

const propertySchema = new Schema(
  {
    code: { type: String, required: true, unique: true, match: /^GH-\d{6}$/ },
    slug: { type: String, required: true, unique: true },
    title: localized,
    description: localized,
    transaction: { type: String, enum: TRANSACTIONS, required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    /** Integer cents. Never a floating-point amount. */
    priceMinor: { ...count, required: true },
    currency: { type: String, enum: ['USD'], default: 'USD', required: true },
    cadence: { type: String, enum: CADENCES, required: true },
    city: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    district: { type: Schema.Types.ObjectId, ref: 'District', required: true },
    privacyMode: { type: String, enum: PRIVACY_MODES, required: true },
    publicLocation: { type: pointSchema, required: true },
    // Private fields are never loaded unless an authorized query asks for them by name.
    privateLocation: { type: pointSchema, required: true, select: false },
    privateAddress: { type: String, maxlength: 300, select: false },
    areaM2: { type: Number, required: true, min: 1 },
    bedrooms: count,
    bathrooms: count,
    livingRooms: count,
    kitchens: count,
    floors: { type: Number, min: 1, validate: whole },
    furnished: { type: Boolean, default: false, required: true },
    parking: { type: Boolean, default: false, required: true },
    status: { type: String, enum: LISTING_STATUSES, default: 'draft', required: true },
    publishedAt: Date,
    expiresAt: Date,
    demo: { type: Boolean, default: false, required: true },
  },
  { timestamps: true, optimisticConcurrency: true, versionKey: 'version' },
);

propertySchema.index({ publicLocation: '2dsphere' });
propertySchema.index({ status: 1, publishedAt: -1, _id: -1 });
propertySchema.index({ status: 1, city: 1, transaction: 1, category: 1, publishedAt: -1, _id: -1 });
propertySchema.index({ status: 1, transaction: 1, cadence: 1, priceMinor: 1, _id: 1 });
// Somali has no stemmer in MongoDB, so words match as written.
propertySchema.index(
  { 'title.so': 'text', 'title.en': 'text', 'description.so': 'text', 'description.en': 'text' },
  { default_language: 'none', name: 'listing_text' },
);

export type PropertyRecord = InferSchemaType<typeof propertySchema> & { _id: Types.ObjectId };
export const PropertyModel = model('Property', propertySchema);
