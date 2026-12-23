// Load workspace .env before all other imports so process.env is populated
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

const envCandidates = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env'),
];

for (const envPath of envCandidates) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';

import { AppModule } from './app/app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  app.useLogger(app.get(PinoLogger));
  app.enableShutdownHooks();

  const configService = app.get(ConfigService);
  const port =
    configService.get<number>('app.workerPort') ?? Number(process.env.WORKER_PORT ?? 3201);

  await app.listen(port);

  Logger.log(`Vibe Message worker-service is running on: http://localhost:${port}/health`);
}

bootstrap().catch((err: unknown) => {
  Logger.error('Worker-service bootstrap failed', err);
  process.exit(1);
});
