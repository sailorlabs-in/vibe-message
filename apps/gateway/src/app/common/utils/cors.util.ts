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
  /** The dashboard's own address; always trusted with credentials. */
  frontendUrl?: string;
}

const logger = new Logger('Cors');

/** True when `path` (with or without the `/api` prefix) is a public CORS path. */
export function isPublicCorsPath(path: string): boolean {
  const requestPath = path.replace(/^\/api(?=\/|$)/, '') || '/';
  return PUBLIC_CORS_PATHS.some((p) => requestPath === p || requestPath.startsWith(`${p}/`));
}

const toOrigin = (url: string | undefined): string | undefined => {
  if (!url) {
    return undefined;
  }
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
};

/**
 * Per-request CORS options: every origin is allowed in self-hosted mode, in
 * development and on public paths; otherwise only ALLOWED_ORIGINS (and
 * requests without an Origin header).
 *
 * The dashboard session lives in httpOnly cookies, so credentials are only
 * allowed for trusted origins (ALLOWED_ORIGINS and FRONTEND_URL), and for any
 * origin in development. Other origins may still call the public SDK routes,
 * which need no cookies.
 */
export function createCorsDelegate(settings: CorsSettings): CorsOptionsDelegate<Request> {
  const trusted = new Set(
    [...settings.allowedOrigins, settings.frontendUrl]
      .map((origin) => toOrigin(origin?.trim()))
      .filter((origin): origin is string => Boolean(origin))
  );
  const isDevelopment = settings.nodeEnv === 'development';

  return (req: Request, callback: (err: Error | null, options: CorsOptions) => void) => {
    const allowAll = settings.isSelfHosted || isDevelopment || isPublicCorsPath(req.path);
    const origin = req.headers.origin;

    callback(null, {
      origin: (origin, originCallback) => {
        if (allowAll || !origin || settings.allowedOrigins.includes(origin)) {
          return originCallback(null, true);
        }
        logger.error(`Blocked by CORS: ${origin}`);
        return originCallback(new Error('Not allowed by CORS'), false);
      },
      credentials: isDevelopment || !origin || trusted.has(origin),
    });
  };
}
