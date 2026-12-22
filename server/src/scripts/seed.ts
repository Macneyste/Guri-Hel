import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { loadEnv } from '../config/env.js';
import { runSeed } from './seed-run.js';

const env = loadEnv(process.env);
await connectDatabase(env);
try {
  const { cities, listings } = await runSeed(env);
  console.log(`Demo data is ready: ${cities} cities and ${listings} listings.`);
} finally {
  await disconnectDatabase();
}
