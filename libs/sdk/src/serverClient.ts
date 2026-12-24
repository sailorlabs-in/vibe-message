import CryptoJS from 'crypto-js';
import type {
  BatchMessage,
  BatchResultItem,
  NotificationData,
  NotificationStats,
  NotificationStatus,
  SendOptions,
  SendResult,
  ServerInitOptions,
} from './server-types';
import { encryptPayload } from './utils/crypto';

const DEFAULT_BASE_URL = 'https://vibemessage.sailorlabs.in/api';

/**
 * Error thrown by {@link NotificationServerClient} when the gateway rejects a request.
 * `code` is the server's `errorCode` (for example `push.batch-too-large`) when it sent one,
 * `status` the HTTP status code (0 when the request never reached the server).
 */
export type VibeServerError = Error & { code?: string; status?: number };

/** Wire shape of one message in `/push/send` and `/push/batch`. */
interface PushMessagePayload {
  notification: Record<string, unknown>;
  targets?: {
    externalUserIds?: string[];
    topics?: string[];
    properties?: SendOptions['properties'];
  };
  scheduledAt?: string;
  options?: {
    ttl?: number;
    urgency?: SendOptions['urgency'];
    collapseKey?: string;
  };
  idempotencyKey?: string;
}

/** Copies only the keys whose value is not `undefined`; returns `undefined` when none are left. */
function compact<T extends Record<string, unknown>>(value: T): T | undefined {
  const result: Record<string, unknown> = {};
  let hasKey = false;
  Object.keys(value).forEach((key) => {
    if (value[key] !== undefined) {
      result[key] = value[key];
      hasKey = true;
    }
  });
  return hasKey ? (result as T) : undefined;
}

/** `undefined` for an empty array, the array otherwise. */
function nonEmpty<T>(list: T[] | undefined): T[] | undefined {
  return list && list.length > 0 ? list : undefined;
}

/** `undefined` for an empty object, the object otherwise. */
function nonEmptyObject<T extends object>(value: T | undefined): T | undefined {
  return value && Object.keys(value).length > 0 ? value : undefined;
}

/**
 * Builds the encrypted request body of one message from a notification and its {@link SendOptions}.
 * Empty targets and options are left out, so the gateway sees the same payload as SDK 1.1.
 */
function buildMessagePayload(
  notification: Record<string, unknown>,
  options: SendOptions
): PushMessagePayload {
  const scheduledAt =
    options.scheduledAt instanceof Date ? options.scheduledAt.toISOString() : options.scheduledAt;

  const payload: PushMessagePayload = {
    notification,
    targets: compact({
      externalUserIds: nonEmpty(options.externalUsers),
      topics: nonEmpty(options.topics),
      properties: nonEmptyObject(options.properties),
    }),
    scheduledAt: scheduledAt || undefined,
    options: compact({
      ttl: options.ttl,
      urgency: options.urgency,
      collapseKey: options.collapseKey,
    }),
    idempotencyKey: options.idempotencyKey || undefined,
  };

  return compact(payload as unknown as Record<string, unknown>) as unknown as PushMessagePayload;
}

/** A silent (data-only) notification: no title or body, flagged `silent`. */
function silentNotificationPayload(data: Record<string, any>): Record<string, unknown> {
  return { data, silent: true };
}

/**
 * Server-side client for Vibe Message. Signs every request by encrypting it with the app's
 * secret key, so it must only run on your backend (Node 18+, Deno, Bun, edge runtimes with
 * `fetch`). Never ship the secret key to a browser.
 */
export class NotificationServerClient {
  private baseUrl: string;
  private appId: string;
  private secretKey: string;

  /**
   * @param options `appId` and `secretKey` from the dashboard; `baseUrl` defaults to the
   * Vibe Message cloud (`https://vibemessage.sailorlabs.in/api`). Self-hosted installs pass
   * `https://<your-host>/api`.
   */
  constructor(options: ServerInitOptions) {
    this.baseUrl = (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.appId = options.appId;
    this.secretKey = options.secretKey;
  }

  /**
   * Sends a visible push notification.
   *
   * Without targets it goes to every active device of the app. `externalUsers`, `topics` and
   * `properties` narrow it down and combine with AND. Pass `scheduledAt` to send later,
   * `idempotencyKey` to make retries safe.
   *
   * @example
   * await server.notification({
   *   notificationData: { title: 'Order shipped', body: 'Arrives Friday', click_action: '/orders/42' },
   *   externalUsers: ['user-42'],
   *   urgency: 'high',
   * });
   *
   * @returns The created notification id and the per-device send counts.
   * @throws {VibeServerError} When the gateway rejects the request.
   */
  async notification<TData = Record<string, any>>(
    options: { notificationData: NotificationData<TData> } & SendOptions
  ): Promise<SendResult> {
    const { notificationData, ...sendOptions } = options;
    return this.post<SendResult>(
      '/push/send',
      buildMessagePayload(notificationData as Record<string, unknown>, sendOptions)
    );
  }

  /**
   * Sends a silent (data-only) push: nothing is shown, the page receives `data` through
   * `onSilentMessage`. Use it to trigger background syncs or in-app updates.
   *
   * @returns The created notification id and the per-device send counts.
   * @throws {VibeServerError} When the gateway rejects the request.
   */
  async silentNotification(
    options: { data: Record<string, any> } & SendOptions
  ): Promise<SendResult> {
    const { data, ...sendOptions } = options;
    return this.post<SendResult>(
      '/push/send',
      buildMessagePayload(silentNotificationPayload(data), sendOptions)
    );
  }

  /**
   * Sends up to 100 messages in one request (like FCM's `sendEach`). Each message carries
   * either `notificationData` or `silentData` plus its own {@link SendOptions}. One invalid
   * message does not fail the others: check `success` on every result.
   *
   * @returns One result per message, in the same order (`index` matches the input position).
   * @throws {VibeServerError} When the whole batch is rejected (for example more than 100 messages).
   */
  async sendEach<TData = Record<string, any>>(
    messages: BatchMessage<TData>[]
  ): Promise<BatchResultItem[]> {
    const payloadMessages = messages.map((message) => {
      const { notificationData, silentData, ...sendOptions } = message;
      const notification =
        notificationData !== undefined
          ? (notificationData as Record<string, unknown>)
          : silentNotificationPayload(silentData || {});
      return buildMessagePayload(notification, sendOptions);
    });

    const result = await this.post<{ results: BatchResultItem[] }>('/push/batch', {
      messages: payloadMessages,
    });
    return result.results;
  }

  /**
   * Reads the status of a notification: whether it is scheduled, dispatched or cancelled, and
   * its delivery stats. With `includeLogs` it also returns one entry per targeted device.
   *
   * @throws {VibeServerError} `notification.not-found` when the notification does not belong to this app.
   */
  async getNotification(
    notificationId: number,
    options: { includeLogs?: boolean } = {}
  ): Promise<NotificationStatus> {
    return this.post<NotificationStatus>(
      '/push/status',
      compact({ notificationId, includeLogs: options.includeLogs ? true : undefined }) ?? {}
    );
  }

  /**
   * Shortcut for the delivery counters of a notification (sent, delivered, clicked and so on).
   *
   * @throws {VibeServerError} `notification.not-found` when the notification does not belong to this app.
   */
  async getDeliveryStats(notificationId: number): Promise<NotificationStats> {
    const status = await this.getNotification(notificationId);
    return status.stats;
  }

  /**
   * Cancels a scheduled notification that has not been dispatched yet.
   *
   * @throws {VibeServerError} `notification.not-cancellable` when it was never scheduled,
   * is already dispatched or was cancelled before.
   */
  async cancelScheduled(
    notificationId: number
  ): Promise<{ notificationId: number; cancelled: true }> {
    return this.post<{ notificationId: number; cancelled: true }>('/push/cancel', {
      notificationId,
    });
  }

  /**
   * Computes the user hash the browser needs to read a user's inbox: lowercase hex
   * HMAC-SHA256 of `externalUserId` keyed with the app's secret key. Compute it on your server
   * after authenticating the user and hand it to the page; never compute it in the browser.
   */
  createUserHash(externalUserId: string): string {
    return CryptoJS.HmacSHA256(externalUserId, this.secretKey)
      .toString(CryptoJS.enc.Hex)
      .toLowerCase();
  }

  /**
   * POSTs `{ appId, payload }` with `payload` AES-encrypted with the secret key, and unwraps
   * `{ success: true, data }`.
   *
   * @throws {VibeServerError} With the server's `errorCode` as `code` and the HTTP status.
   */
  private async post<T>(path: string, payload: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appId: this.appId,
          payload: encryptPayload(payload, this.secretKey),
        }),
      });
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      const error: VibeServerError = new Error(
        `Could not reach Vibe Message at ${this.baseUrl}: ${reason}`
      );
      error.status = 0;
      throw error;
    }

    let body: any = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    if (!response.ok || !body || body.success !== true) {
      const error: VibeServerError = new Error(
        (body && typeof body.message === 'string' && body.message) ||
          `Vibe Message request to ${path} failed with HTTP ${response.status}`
      );
      error.code = body && typeof body.errorCode === 'string' ? body.errorCode : undefined;
      error.status = response.status;
      throw error;
    }

    return body.data as T;
  }
}

/**
 * Creates the server client. Use it only on your backend: the secret key must never reach a
 * browser.
 */
export function initServerClient(options: ServerInitOptions): NotificationServerClient {
  return new NotificationServerClient(options);
}
