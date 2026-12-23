import mongoose from 'mongoose';

/**
 * `sanitizeFilter` turns every operator into a plain value. This marks one operator that our own
 * code wrote. Never pass an object that came from a request.
 */
export const op = <Operator extends object>(operator: Operator) => mongoose.trusted(operator);
