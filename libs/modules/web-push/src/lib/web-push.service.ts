import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { VapidConfig } from '@vibe-message/config';
import { RedisService } from '@vibe-message/redis';
import * as webpush from 'web-push';

import { DEFAULT_VAPID_SUBJECT, VAPID_KEYS_REDIS_KEY } from './web-push.constants';
import { getDevicePlatform, isDummyVapidKey } from './web-push.util';

export interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

export type WebPushSubscription = webpush.PushSubscription;
export type WebPushSendResult = webpush.SendResult;

/** Per-message Web Push transport options (all optional; omitted = web-push defaults). */
export interface WebPushSendOptions {
  /** Seconds the push service keeps the message for an offline device. */
  TTL?: number;
  urgency?: webpush.Urgency;
  /** `Topic` header: a newer message with the same topic replaces an undelivered older one. */
  topic?: string;
}

/**
 * Sends Web Push messages with one VAPID key pair for the whole deployment.
 *
 * Keys come from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY. When those are missing
 * or placeholders, a pair is generated once and stored in Redis
 * (`vibe:vapid-keys`, SET NX), so the gateway (which hands the public key to
 * browsers) and the worker (which signs the pushes) always agree.
 */
@Injectable()
export class WebPushService implements OnModuleInit {
  private readonly logger = new Logger(WebPushService.name);
  private readonly subject: string;
  private keysPromise?: Promise<VapidKeyPair>;

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService
  ) {
    const vapid = this.configService.get<VapidConfig>('vapid');
    this.subject = vapid?.subject || DEFAULT_VAPID_SUBJECT;
  }

  async onModuleInit(): Promise<void> {
    await this.getKeys();
  }

  static getDevicePlatform(subscriptionJson: string): string {
    return getDevicePlatform(subscriptionJson);
  }

  /** VAPID public key handed to browsers (`applicationServerKey`). */
  async getPublicKey(): Promise<string> {
    return (await this.getKeys()).publicKey;
  }

  /** Signs and sends one push message. Rejects with web-push's `WebPushError`. */
  async sendNotification(
    subscription: WebPushSubscription,
    payload: string,
    options?: WebPushSendOptions
  ): Promise<WebPushSendResult> {
    const keys = await this.getKeys();
    const requestOptions: webpush.RequestOptions = {
      vapidDetails: { subject: this.subject, ...keys },
    };
    if (options?.TTL !== undefined) {
      requestOptions.TTL = options.TTL;
    }
    if (options?.urgency) {
      requestOptions.urgency = options.urgency;
    }
    if (options?.topic) {
      requestOptions.topic = options.topic;
    }
    return webpush.sendNotification(subscription, payload, requestOptions);
  }

  private getKeys(): Promise<VapidKeyPair> {
    if (!this.keysPromise) {
      this.keysPromise = this.resolveKeys().catch((err: unknown) => {
        // Let the next call retry instead of caching the failure.
        this.keysPromise = undefined;
        throw err;
      });
    }
    return this.keysPromise;
  }

  private async resolveKeys(): Promise<VapidKeyPair> {
    const vapid = this.configService.get<VapidConfig>('vapid');
    const configured = { publicKey: vapid?.publicKey ?? '', privateKey: vapid?.privateKey ?? '' };

    if (!isDummyVapidKey(configured.publicKey) && !isDummyVapidKey(configured.privateKey)) {
      if (this.isUsable(configured)) {
        return configured;
      }
      this.logger.warn('Configured VAPID keys are invalid; using a shared generated pair instead.');
    }

    return this.getSharedGeneratedKeys();
  }

  /** Validates a pair the same way web-push does before sending. */
  private isUsable(keys: VapidKeyPair): boolean {
    try {
      webpush.getVapidHeaders(
        'https://fcm.googleapis.com',
        this.subject,
        keys.publicKey,
        keys.privateKey,
        'aes128gcm'
      );
      return true;
    } catch (err) {
      this.logger.warn(`VAPID key check failed: ${err instanceof Error ? err.message : err}`);
      return false;
    }
  }

  private async getSharedGeneratedKeys(): Promise<VapidKeyPair> {
    const client = this.redisService.client;
    try {
      const raw = await client.get(VAPID_KEYS_REDIS_KEY);
      const existing = this.parseKeys(raw);
      if (existing) {
        return existing;
      }
      if (raw) {
        // Corrupt value: drop it so the NX write below can replace it.
        await client.del(VAPID_KEYS_REDIS_KEY);
      }

      const generated = webpush.generateVAPIDKeys();
      // NX: if another process stored a pair first, keep and use theirs.
      await client.set(VAPID_KEYS_REDIS_KEY, JSON.stringify(generated), 'NX');
      const stored = this.parseKeys(await client.get(VAPID_KEYS_REDIS_KEY)) ?? generated;
      if (stored.publicKey === generated.publicKey) {
        this.logger.log('Generated VAPID keys and stored them in Redis for all services.');
      }
      return stored;
    } catch (err) {
      this.logger.error(
        `Could not share VAPID keys through Redis (${err instanceof Error ? err.message : err}); ` +
          'using a process-local pair. Set VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in production.'
      );
      return webpush.generateVAPIDKeys();
    }
  }

  private parseKeys(raw: string | null): VapidKeyPair | null {
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<VapidKeyPair>;
      if (
        typeof parsed.publicKey === 'string' &&
        typeof parsed.privateKey === 'string' &&
        this.isUsable(parsed as VapidKeyPair)
      ) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    } catch {
      // fall through: treat as missing
    }
    return null;
  }
}
