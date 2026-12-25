import { createHmac } from 'node:crypto';

/**
 * Stand-in for the vibe-message SDK (mapped in jest.e2e.config.js). Records
 * every server-side push (internal admin notifications) instead of calling
 * the real service. `failInit` / `failNext` make the next client creation or
 * send throw, to exercise error handling.
 */
export interface SentNotification {
  /** Options the client was created with (baseUrl, appId, secretKey). */
  client: { baseUrl?: string; appId: string; secretKey: string };
  notificationData: {
    title?: string;
    body?: string;
    icon?: string;
    click_action?: string;
    tag?: string;
    renotify?: boolean;
    actions?: Array<{ action: string; title: string; url?: string }>;
    data?: Record<string, unknown> | string;
  };
  externalUsers?: string[];
  scheduledAt?: string | Date;
  ttl?: number;
  urgency?: string;
  collapseKey?: string;
}

export const vibeMock = {
  sent: [] as SentNotification[],
  failInit: false,
  failNext: false,
  reset(): void {
    this.sent.length = 0;
    this.failInit = false;
    this.failNext = false;
  },
};

export interface ServerInitOptions {
  baseUrl?: string;
  appId: string;
  secretKey: string;
}

export class NotificationServerClient {
  constructor(private readonly options: ServerInitOptions) {
    if (vibeMock.failInit) {
      throw new Error('vibe-message init failed (e2e stub)');
    }
  }

  async notification(payload: Omit<SentNotification, 'client'>) {
    if (vibeMock.failNext) {
      vibeMock.failNext = false;
      throw new Error('vibe-message send failed (e2e stub)');
    }
    vibeMock.sent.push({ ...payload, client: { ...this.options } });
    return {
      success: true,
      data: { delivered: payload.externalUsers?.length ?? 0 },
    };
  }

  /** Same algorithm as the real SDK, so the gateway accepts the hash on the inbox routes. */
  createUserHash(externalUserId: string): string {
    return createHmac('sha256', this.options.secretKey).update(externalUserId).digest('hex');
  }

  /** Same as notification(), with the old positional signature. */
  async sendNotification(
    notificationData: SentNotification['notificationData'],
    externalUsers?: string[]
  ) {
    return this.notification({ notificationData, externalUsers });
  }
}

export function initServerClient(options: ServerInitOptions) {
  return new NotificationServerClient(options);
}

/** Browser client: never used server-side, present so imports resolve. */
export class NotificationClient {
  constructor(..._args: unknown[]) {
    throw new Error('NotificationClient is browser-only (e2e stub)');
  }
}

export function initNotificationClient(..._args: unknown[]): never {
  throw new Error('initNotificationClient is browser-only (e2e stub)');
}
