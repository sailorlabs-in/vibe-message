import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@vibe-message/config';

import { DatabaseService } from './database.service';
import { createDataSourceOptions, type DatabaseConnectionSettings } from './datasource';

/**
 * Opens the Postgres connection from the `database` config namespace and runs
 * pending migrations on startup. Apps register repositories with
 * `TypeOrmModule.forFeature([...])` in their own modules.
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createDataSourceOptions(config.getOrThrow<DatabaseConnectionSettings>('database')),
    }),
  ],
  providers: [DatabaseService],
  exports: [TypeOrmModule, DatabaseService],
})
export class DatabaseModule {}
