import { Logger } from '@nestjs/common';
import type {
  CorsOptions,
  CorsOptionsDelegate,
} from '@nestjs/common/interfaces/external/cors-options.interface';
import type { Request } from 'express';

/** Paths any origin may call: SDK, public push API, health and license checks. */
export const PUBLIC_CORS_PATHS = ['/health', '/sdk', '/push', '/user/verify-license'];

export interface CorsSettings {
  isSelfHosted: boolean;
  nodeEnv: string;
  allowedOrigins: string[];
}

const logger = new Logger('Cors');

/** True when `path` (with or without the `/api` prefix) is a public CORS path. */
export function isPublicCorsPath(path: string): boolean {
  const requestPath = path.replace(/^\/api(?=\/|$)/, '') || '/';
  return PUBLIC_CORS_PATHS.some((p) => requestPath === p || requestPath.startsWith(`${p}/`));
}

/**
 * Per-request CORS options: every origin is allowed in self-hosted mode, in
 * development and on public paths; otherwise only ALLOWED_ORIGINS (and
 * requests without an Origin header).
 */
export function createCorsDelegate(settings: CorsSettings): CorsOptionsDelegate<Request> {
  return (req: Request, callback: (err: Error | null, options: CorsOptions) => void) => {
    const allowAll =
      settings.isSelfHosted || settings.nodeEnv === 'development' || isPublicCorsPath(req.path);

    callback(null, {
      origin: (origin, originCallback) => {
        if (allowAll || !origin || settings.allowedOrigins.includes(origin)) {
          return originCallback(null, true);
        }
        logger.error(`Blocked by CORS: ${origin}`);
        return originCallback(new Error('Not allowed by CORS'), false);
      },
      credentials: true,
    });
  };
}
