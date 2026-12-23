// Load the workspace .env before all other imports so process.env is populated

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

import { Logger, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger as PinoLogger } from '@vibe-message/logger';
import * as express from 'express';

import { AppModule } from './app/app.module';
import { PushService } from './app/push/services/push.service';
import { InternalNotificationService } from './app/system/services/internal-notification.service';
import { UsersService } from './app/users/services/users.service';
import { configureApp, SWAGGER_PATH } from './setup-app';

const logger = new Logger('Bootstrap');

/** Self-hosted instances must present an enterprise key accepted by the main server. */
async function verifyEnterpriseLicense(): Promise<void> {
  const enterpriseKey = process.env.ENTERPRISE_KEY;
  if (!enterpriseKey) {
    logger.error(
      '❌ Enterprise Error: ENTERPRISE_KEY environment variable is required for self-hosted deployments.'
    );
    process.exit(1);
  }

  const verifyUrl = process.env.VIBE_MAIN_SERVER_URL || 'http://localhost:3201/api';
  logger.log(`📡 Verifying license key with main server: ${verifyUrl}`);
  try {
    const response = await fetch(
      `${verifyUrl}/user/verify-license?licenseKey=${encodeURIComponent(enterpriseKey)}`,
      { method: 'GET' }
    );

    const resData: any = await response.json();
    if (!response.ok || !resData.success || !resData.data?.valid) {
      logger.error('❌ Enterprise Error: Invalid or inactive ENTERPRISE_KEY.');
      process.exit(1);
    }
    logger.log('✅ Enterprise License verified successfully!');
    logger.log(`👤 License Owner: ${resData.data.ownerName} (${resData.data.ownerEmail})`);
  } catch (err) {
    logger.error(
      `❌ Enterprise Error: Failed to contact the validation server. ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    process.exit(1);
  }
}

/** Self-hosted mode serves the built dashboard (apps/frontend/dist) with an SPA fallback. */
function serveFrontend(app: NestExpressApplication): void {
  const candidates = [
    path.join(__dirname, '..', '..', 'frontend', 'dist'),
    path.join(process.cwd(), 'apps', 'frontend', 'dist'),
  ];
  const frontendDistPath = candidates.find((p: string) => fs.existsSync(p));
  if (!frontendDistPath) {
    logger.warn(`⚠️ Frontend build not found at: ${candidates[0]}. Frontend serving bypassed.`);
    return;
  }

  logger.log(`📂 Serving static frontend from: ${frontendDistPath}`);
  const expressApp = app.getHttpAdapter().getInstance() as express.Application;
  expressApp.use(express.static(frontendDistPath));
  // Client-side routing: unmatched non-API routes get index.html
  expressApp.get(
    /.*/,
    (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.path.startsWith('/api') || req.path.startsWith(SWAGGER_PATH)) {
        return next();
      }
      res.sendFile(path.join(frontendDistPath, 'index.html'));
    }
  );
}

/** Super admin, internal notifications app, and encryption of legacy notifications. */
async function seedDatabase(app: INestApplication): Promise<void> {
  try {
    await app.get(UsersService).ensureSuperAdminCreated();
    await app.get(InternalNotificationService).getOrCreateInternalApp();
    await app.get(PushService).ensureNotificationsEncrypted();
  } catch (err) {
    logger.error(`⚠️ Database seeding failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function bootstrap(): Promise<void> {
  const isSelfHosted = process.env.IS_SELF_HOSTED === 'true';
  if (isSelfHosted) {
    logger.log('🚀 Starting Vibe Message in Self-Hosted Enterprise Mode...');
    await verifyEnterpriseLicense();
  } else {
    logger.log('🚀 Starting Vibe Message in Standard Cloud Mode...');
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(app.get(PinoLogger));

  const prefix = configureApp(app);
  if (isSelfHosted) {
    serveFrontend(app);
  }

  const port = process.env.GATEWAY_PORT ?? process.env.PORT ?? 3201;
  await app.listen(port);
  logger.log(`🚀 Vibe Message Gateway running on: http://localhost:${port}/${prefix}`);
  logger.log(`📖 API docs: http://localhost:${port}${SWAGGER_PATH}`);
  logger.log(`📝 Environment: ${process.env.NODE_ENV ?? 'development'}`);

  await seedDatabase(app);
}

bootstrap().catch((err: unknown) => {
  logger.error('❌ Application bootstrap failed', err);
  process.exit(1);
});
