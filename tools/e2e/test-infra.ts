import Module from 'module';

import { Redis } from 'ioredis';
import { Client } from 'pg';

import { testDatabaseName } from './load-env';

const { libSource } = require('./lib-aliases') as {
  libSource: (request: string) => string | undefined;
};

/** Connection to the maintenance database, to CREATE / DROP the test one. */
const adminClient = (): Client => {
  const url = new URL(process.env.DATABASE_URL as string);
  url.pathname = `/${encodeURIComponent(process.env.DB_ADMIN_DATABASE || 'postgres')}`;
  return new Client({ connectionString: url.toString() });
};

const quoted = (name: string): string => `"${name.replace(/"/g, '""')}"`;

async function withAdmin(run: (client: Client) => Promise<void>) {
  const client = adminClient();
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
}

export async function recreateTestDatabase(): Promise<void> {
  const name = quoted(testDatabaseName());
  await withAdmin(async (client) => {
    await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${name}`);
  });
}

/**
 * Global setup runs outside Jest's module registry, so moduleNameMapper does
 * not apply: point `@vibe-message/*` at the library sources here as well.
 */
let aliasesRegistered = false;
function registerLibAliases(): void {
  if (aliasesRegistered) {
    return;
  }
  aliasesRegistered = true;
  const moduleWithResolver = Module as unknown as {
    _resolveFilename: (request: string, ...rest: unknown[]) => string;
  };
  const original = moduleWithResolver._resolveFilename;
  moduleWithResolver._resolveFilename = function (request, ...rest) {
    return original.call(this, libSource(request) ?? request, ...rest);
  };
}

/**
 * Builds the schema exactly like a fresh production install: the migrations
 * (the baseline creates every table) with synchronize off. The apps then boot
 * with DB_SYNCHRONIZE=false and find nothing pending. Entity changes without
 * a migration are reported, since production would miss them too.
 */
export async function buildTestSchema(): Promise<void> {
  registerLibAliases();
  // Required lazily: datasource.ts reads process.env when it is loaded.

  const { DataSource } = require('typeorm');

  const { createDataSourceOptions } = require('../../libs/persistence/database/src/lib/datasource');
  const dataSource = new DataSource({
    ...createDataSourceOptions({
      url: process.env.DATABASE_URL,
      synchronize: false,
      logging: false,
    }),
    migrationsRun: false,
  });
  await dataSource.initialize();
  try {
    await dataSource.runMigrations({ transaction: 'each' });
    const pending = await dataSource.driver.createSchemaBuilder().log();
    if (pending.upQueries.length > 0) {
      console.warn(
        `\nWARNING: the entities differ from the migrated schema (${pending.upQueries.length} statement(s)). Add a migration:\n` +
          pending.upQueries.map((q: { query: string }) => `  ${q.query}`).join('\n')
      );
    }
  } finally {
    await dataSource.destroy();
  }
}

export async function dropTestDatabase(): Promise<void> {
  const name = quoted(testDatabaseName());
  await withAdmin(async (client) => {
    await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  });
}

export async function flushTestRedis(): Promise<void> {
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
