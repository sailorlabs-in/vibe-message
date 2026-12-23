import {
  GlobalExceptionFilter,
  RequestIdMiddleware,
  ResponseInterceptor,
} from '@vibe-message/common';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import type { Application, NextFunction, Request, Response } from 'express';

import { AUTH_COOKIES } from './app/auth/constants/auth.constants';
import { createCorsDelegate } from './app/common/utils/cors.util';
import { validationExceptionFactory } from './app/common/utils/validation-exception.util';
import { SECRET_USER_FIELDS } from './app/users/utils/user-serializer.util';

export const SWAGGER_PATH = '/docs';

interface AppSettings {
  nodeEnv: string;
  isProduction: boolean;
  isSelfHosted: boolean;
  allowedOrigins: string[];
  frontendUrl?: string;
  swaggerUser: string;
  swaggerPass: string;
}

function appSettings(app: INestApplication): AppSettings {
  const config = app.get(ConfigService);
  const nodeEnv = config.get<string>('app.nodeEnv') ?? 'development';
  return {
    nodeEnv,
    isProduction: config.get<boolean>('app.isProduction') ?? nodeEnv.toLowerCase() === 'production',
    isSelfHosted: config.get<boolean>('app.isSelfHosted') ?? false,
    allowedOrigins: config.get<string[]>('app.allowedOrigins') ?? [],
    frontendUrl: config.get<string>('app.frontendUrl'),
    swaggerUser: config.get<string>('app.swaggerUser') ?? '',
    swaggerPass: config.get<string>('app.swaggerPass') ?? '',
  };
}

/**
 * Routes are served under `/api` except in cloud production, where the
 * ingress already maps `/api` to the gateway. Self-hosted always uses `/api`.
 */
export function resolveGlobalPrefix(settings: {
  isSelfHosted: boolean;
  isProduction: boolean;
}): string {
  return settings.isSelfHosted || !settings.isProduction ? 'api' : '';
}

/**
 * Applies the HTTP pipeline shared by main.ts and the e2e tests: trust proxy,
 * global prefix, CORS, request ids, validation, the response envelope, the
 * exception filter and the basic-auth protected Swagger UI.
 * Returns the global prefix in use ('api' or '').
 */
export function configureApp(app: INestApplication): string {
  const settings = appSettings(app);
  const expressApp = app.getHttpAdapter().getInstance() as Application;

  // Rate limiting sees the client IP behind the Nginx ingress
  expressApp.set('trust proxy', 1);

  const prefix = resolveGlobalPrefix(settings);
  app.setGlobalPrefix(prefix);

  app.enableCors(createCorsDelegate(settings));
  app.use(new RequestIdMiddleware().use);

  // Many endpoints read `@Body() body: any`, so unknown fields stay allowed
  // (no whitelist / forbidNonWhitelisted): same behaviour as before.
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, exceptionFactory: validationExceptionFactory })
  );
  app.useGlobalInterceptors(new ResponseInterceptor([...SECRET_USER_FIELDS]));
  app.useGlobalFilters(new GlobalExceptionFilter());

  setupSwagger(app, expressApp, settings);
  return prefix;
}

function setupSwagger(app: INestApplication, expressApp: Application, settings: AppSettings): void {
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Vibe Message API')
    .setDescription('FCM-style notification platform backend')
    .setVersion('1.0.0')
    .addCookieAuth(AUTH_COOKIES.ACCESS_TOKEN, {
      type: 'apiKey',
      in: 'cookie',
      name: AUTH_COOKIES.ACCESS_TOKEN,
      description:
        'Signed httpOnly session cookie set by POST /api/auth/login (in non-production, encrypt the password first with POST /api/crypto/encrypt)',
    })
    .addTag('Health', 'System health checks')
    .addTag(
      'External Notifications APIs',
      'Public-facing endpoints for SDKs and server integrations'
    )
    .addTag('Internal App APIs', 'Endpoints for the Vibe Message frontend')
    .addTag('Apps', 'App configuration and management')
    .addTag('Admin', 'Administrative operations')
    .addTag('System', 'System-level configurations and metrics')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  if (settings.isSelfHosted) {
    excludeLicensingRoutes(document);
  }

  // Basic auth on the Swagger UI
  expressApp.use(SWAGGER_PATH, (req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/' || req.path === '/index.html' || req.path.includes('swagger')) {
      const b64auth = (req.headers.authorization || '').split(' ')[1] || '';
      const [login, password] = Buffer.from(b64auth, 'base64').toString().split(':');
      if (
        settings.swaggerPass &&
        login === settings.swaggerUser &&
        password === settings.swaggerPass
      ) {
        return next();
      }
      res.set('WWW-Authenticate', 'Basic realm="401"');
      return res.status(401).send('Authentication required.');
    }
    return next();
  });

  SwaggerModule.setup(SWAGGER_PATH, app, document);
}

/** Self-hosted docs hide the enterprise licensing routes of the cloud edition. */
function excludeLicensingRoutes(document: OpenAPIObject): void {
  const filteredPaths: OpenAPIObject['paths'] = {};
  for (const path of Object.keys(document.paths)) {
    if (!path.includes('enterprise-key') && !path.includes('verify-license')) {
      filteredPaths[path] = document.paths[path];
    }
  }
  document.paths = filteredPaths;
}
