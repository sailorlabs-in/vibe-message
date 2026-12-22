import { DataSource, type DataSourceOptions } from 'typeorm';

import { entities } from './database.entities';
import { migrations } from './database.migrations';

/** The subset of the `database` config namespace the DataSource needs. */
export interface DatabaseConnectionSettings {
  url?: string;
  synchronize?: boolean;
  logging?: boolean;
}

/** Reads the connection settings straight from environment variables. */
export function databaseSettingsFromEnv(
  env: NodeJS.ProcessEnv = process.env
): DatabaseConnectionSettings {
  return {
    url: env.DATABASE_URL,
    synchronize: env.DB_SYNCHRONIZE === 'true',
    logging: env.DB_LOGGING === 'true',
  };
}

/**
 * Postgres DataSource options shared by the Nest DatabaseModule and the
 * TypeORM CLI. Entities and migrations are listed as classes (not globs) so
 * they survive webpack bundling. Pending migrations run on startup;
 * `synchronize` stays off unless DB_SYNCHRONIZE=true (local throwaway DBs).
 */
export function createDataSourceOptions(
  settings: DatabaseConnectionSettings = databaseSettingsFromEnv()
): DataSourceOptions {
  return {
    type: 'postgres',
    url: settings.url,
    entities,
    migrations,
    migrationsRun: true,
    migrationsTableName: 'migrations',
    synchronize: settings.synchronize ?? false,
    logging: settings.logging ?? false,
  };
}

/** Options built from the current process environment (used by the CLI). */
export const dbOptions: DataSourceOptions = createDataSourceOptions();

/** DataSource for the TypeORM CLI (`typeorm migration:run -d ...`). */
const dataSource = new DataSource(dbOptions);
export default dataSource;
