#!/usr/bin/env node
/**
 * E2E runner (npm run test:e2e / test:e2e:fast).
 *
 *   node tools/e2e/run-e2e.js [--mode=full|fast] [jest args / spec paths]
 *
 * 1. Loads the test env (real env vars > .env.test > .env.test.example).
 * 2. Runs Jest. Its global setup creates a fresh database (the one in
 *    DATABASE_URL, vibe-message-test by default), runs the migrations and
 *    flushes the test Redis DB.
 * 3. Always drops the database and flushes Redis afterwards, also when tests
 *    fail, Jest crashes or the run is interrupted (Ctrl+C). Set
 *    E2E_KEEP_DB=true to keep the database for debugging.
 *
 * Modes: full (default) collects coverage; fast skips it.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const { parse } = require('dotenv');
const { Redis } = require('ioredis');
const { Client } = require('pg');

const ROOT = path.resolve(__dirname, '../..');

function loadEnv() {
  for (const file of ['.env.test', '.env.test.example']) {
    const fullPath = path.join(ROOT, file);
    if (!fs.existsSync(fullPath)) {
      continue;
    }
    for (const [key, value] of Object.entries(parse(fs.readFileSync(fullPath)))) {
      if (!Object.prototype.hasOwnProperty.call(process.env, key)) {
        process.env[key] = value;
      }
    }
  }
  // Same rule as load-env.ts: DB_NAME overrides the database of DATABASE_URL.
  if (process.env.DB_NAME && process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = `/${encodeURIComponent(process.env.DB_NAME)}`;
    process.env.DATABASE_URL = url.toString();
  }
}

function databaseUrl() {
  return new URL(process.env.DATABASE_URL || '');
}

function databaseName() {
  try {
    return decodeURIComponent(databaseUrl().pathname.slice(1));
  } catch {
    return '';
  }
}

function assertSafeTargets() {
  const dbName = databaseName();
  if (!/e2e|test/i.test(dbName)) {
    throw new Error(
      `Refusing to use database "${dbName}": its name (in DATABASE_URL) must contain "e2e" or "test".`
    );
  }
  if (process.env.REDIS_URL) {
    throw new Error('REDIS_URL must be empty for e2e tests (use REDIS_HOST/REDIS_DB).');
  }
  if (!(Number(process.env.REDIS_DB) > 0)) {
    throw new Error('REDIS_DB must be a non-zero logical database.');
  }
}

async function dropDatabase() {
  const adminUrl = databaseUrl();
  adminUrl.pathname = `/${encodeURIComponent(process.env.DB_ADMIN_DATABASE || 'postgres')}`;
  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    const name = `"${databaseName().replace(/"/g, '""')}"`;
    await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  } finally {
    await client.end();
  }
}

async function flushRedis() {
  const redis = new Redis({
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT),
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB),
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });
  try {
    await redis.connect();
    await redis.flushdb();
  } finally {
    redis.disconnect();
  }
}

async function cleanup() {
  if (process.env.E2E_KEEP_DB === 'true') {
    console.log(`\nE2E_KEEP_DB=true: keeping database "${databaseName()}".`);
    return;
  }
  console.log(`\nCleaning up: dropping database "${databaseName()}"...`);
  try {
    await dropDatabase();
    await flushRedis();
    console.log('Test database dropped.');
  } catch (error) {
    console.error(`Cleanup failed: ${error.message}`);
  }
}

function parseArgs(argv) {
  let mode = process.env.MODE || 'full';
  const jestArgs = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--mode=')) {
      mode = arg.slice('--mode='.length);
    } else if (arg === '--mode') {
      mode = argv[(i += 1)];
    } else {
      jestArgs.push(arg);
    }
  }
  if (mode !== 'full' && mode !== 'fast') {
    throw new Error(`Invalid --mode "${mode}" (use full or fast).`);
  }
  return { mode, jestArgs };
}

async function main() {
  loadEnv();
  assertSafeTargets();
  const { mode, jestArgs } = parseArgs(process.argv.slice(2));

  const url = databaseUrl();
  console.log(
    `E2E ${mode.toUpperCase()} MODE: database "${databaseName()}" on ${url.hostname}:${url.port || 5432}, Redis DB ${process.env.REDIS_DB}`
  );

  const jestBin = require.resolve('jest/bin/jest');
  const args = [
    jestBin,
    '--config',
    path.join(ROOT, 'jest.e2e.config.js'),
    ...(mode === 'full' ? ['--coverage'] : []),
    ...jestArgs,
  ];

  let interrupted = false;
  const child = spawn(process.execPath, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR || '1' },
  });

  // Ctrl+C reaches Jest through the terminal too; wait for it to stop, then clean up.
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      interrupted = true;
      child.kill(signal);
    });
  }

  const exitCode = await new Promise((resolve) => {
    child.on('error', (error) => {
      console.error(`Could not start Jest: ${error.message}`);
      resolve(1);
    });
    child.on('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });

  await cleanup();
  process.exit(interrupted ? 130 : exitCode);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
