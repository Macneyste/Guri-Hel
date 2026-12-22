// Starts a local MongoDB replica set on 127.0.0.1:27018, with Docker or an installed mongod.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import mongoose from 'mongoose';

const PORT = 27018;
const HOST = `127.0.0.1:${PORT}`;

function connect() {
  return mongoose
    .createConnection(`mongodb://${HOST}/admin?directConnection=true`, {
      serverSelectionTimeoutMS: 1_000,
    })
    .asPromise();
}

async function tryConnect() {
  try {
    return await connect();
  } catch {
    return undefined;
  }
}

function works(command, args) {
  return spawnSync(command, args, { stdio: 'ignore', windowsHide: true }).status === 0;
}

function startMongod() {
  const command = process.env.MONGOD_PATH ?? 'mongod';
  if (!works(command, ['--version'])) {
    console.error(
      'Neither Docker nor mongod was found.\n' +
        'Install one of them, set MONGOD_PATH, or set MONGODB_URI in .env to a MongoDB Atlas cluster.',
    );
    process.exit(1);
  }
  // Outside the project, so cloud-synced folders do not try to sync live database files.
  const folder = process.env.GURIHEL_DB_DIR ?? join(homedir(), '.gurihel', 'mongodb');
  const data = join(folder, 'data');
  if (!existsSync(data)) mkdirSync(data, { recursive: true });
  const log = join(folder, 'mongod.log');
  spawn(
    command,
    ['--replSet', 'rs0', '--port', String(PORT), '--bind_ip', '127.0.0.1'].concat(
      ['--dbpath', data],
      ['--logpath', log, '--logappend'],
    ),
    { detached: true, stdio: 'ignore', windowsHide: true },
  ).unref();
  console.log(`Starting mongod. Data and log: ${folder}`);
}

async function ensureReplicaSet(connection) {
  const admin = connection.db.admin();
  try {
    await admin.command({ replSetGetStatus: 1 });
  } catch (error) {
    if (error.codeName !== 'NotYetInitialized') throw error;
    await admin.command({
      replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: HOST }] },
    });
  }
  for (let attempt = 0; attempt < 60; attempt++) {
    if ((await admin.command({ hello: 1 })).isWritablePrimary) return;
    await wait(500);
  }
  throw new Error('The replica set did not elect a primary in 30 seconds.');
}

let connection = await tryConnect();
if (!connection) {
  if (works('docker', ['info'])) {
    const { status } = spawnSync('docker', ['compose', 'up', '-d', '--wait'], { stdio: 'inherit' });
    if (status !== 0) process.exit(status ?? 1);
  } else {
    startMongod();
  }
  for (let attempt = 0; attempt < 30 && !connection; attempt++) {
    connection = await tryConnect();
    if (!connection) await wait(500);
  }
}
if (!connection) {
  console.error(`MongoDB did not answer on ${HOST}.`);
  process.exit(1);
}
try {
  await ensureReplicaSet(connection);
  console.log(`MongoDB is ready: mongodb://${HOST}/?replicaSet=rs0`);
} finally {
  await connection.close();
}
