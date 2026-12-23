/**
 * Stand-in for the `web-push` package (mapped in jest.e2e.config.js). Keys are
 * generated and validated like the real library (P-256, base64url), but
 * sendNotification records the message instead of calling a push service.
 *
 *   webPushMock.respondWith = (sub) => ({ statusCode: 410 })  // expire a device
 *   webPushMock.failNext = { statusCode: 500 }                // one transient error
 */
import { createECDH } from 'crypto';

export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  expirationTime?: number | null;
}

export interface SendResult {
  statusCode: number;
  body: string;
  headers: Record<string, string>;
}

export interface SentPush {
  subscription: PushSubscription;
  payload: string | Buffer | null | undefined;
  options?: Record<string, unknown>;
}

/** Same shape as web-push's WebPushError. */
export class WebPushError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public headers: Record<string, string> = {},
    public body = '',
    public endpoint = ''
  ) {
    super(message);
    this.name = 'WebPushError';
  }
}

export const webPushMock = {
  sent: [] as SentPush[],
  /** Rejects the next send with a WebPushError of this status code. */
  failNext: null as { statusCode: number; body?: string } | null,
  /** Per-subscription answer: return a status code >= 400 to reject. */
  respondWith: null as ((sub: PushSubscription) => { statusCode: number }) | null,
  vapidDetails: null as {
    subject: string;
    publicKey: string;
    privateKey: string;
  } | null,
  reset(): void {
    this.sent.length = 0;
    this.failNext = null;
    this.respondWith = null;
  },
};

const fromBase64Url = (value: string): Buffer =>
  Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

export function generateVAPIDKeys(): { publicKey: string; privateKey: string } {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  let privateKey = ecdh.getPrivateKey();
  if (privateKey.length < 32) {
    privateKey = Buffer.concat([Buffer.alloc(32 - privateKey.length), privateKey]);
  }
  return {
    publicKey: ecdh.getPublicKey().toString('base64url'),
    privateKey: privateKey.toString('base64url'),
  };
}

function validateVapid(subject: string, publicKey: string, privateKey: string): void {
  if (!subject || !/^(mailto:|https?:)/.test(subject)) {
    throw new Error('Vapid subject is not a url or mailto url.');
  }
  if (!publicKey || fromBase64Url(publicKey).length !== 65) {
    throw new Error('Vapid public key should be 65 bytes long when decoded.');
  }
  if (!privateKey || fromBase64Url(privateKey).length !== 32) {
    throw new Error('Vapid private key should be 32 bytes long when decoded.');
  }
}

export function setVapidDetails(subject: string, publicKey: string, privateKey: string): void {
  validateVapid(subject, publicKey, privateKey);
  webPushMock.vapidDetails = { subject, publicKey, privateKey };
}

export function getVapidHeaders(
  _audience: string,
  subject: string,
  publicKey: string,
  privateKey: string,
  _contentEncoding?: string
): Record<string, string> {
  validateVapid(subject, publicKey, privateKey);
  return { Authorization: `vapid t=e2e, k=${publicKey}` };
}

export function setGCMAPIKey(_key: string | null): void {
  /* not used */
}

export async function sendNotification(
  subscription: PushSubscription,
  payload?: string | Buffer | null,
  options?: Record<string, unknown>
): Promise<SendResult> {
  if (!subscription?.endpoint) {
    throw new Error('You must pass in a subscription with at least an endpoint.');
  }
  if (webPushMock.failNext) {
    const { statusCode, body = 'push service error (e2e stub)' } = webPushMock.failNext;
    webPushMock.failNext = null;
    throw new WebPushError(
      'Received unexpected response code',
      statusCode,
      {},
      body,
      subscription.endpoint
    );
  }
  const answer = webPushMock.respondWith?.(subscription);
  if (answer && answer.statusCode >= 400) {
    throw new WebPushError(
      'Received unexpected response code',
      answer.statusCode,
      {},
      'push service error (e2e stub)',
      subscription.endpoint
    );
  }
  webPushMock.sent.push({ subscription, payload, options });
  return { statusCode: answer?.statusCode ?? 201, body: '', headers: {} };
}

export default {
  WebPushError,
  generateVAPIDKeys,
  getVapidHeaders,
  sendNotification,
  setGCMAPIKey,
  setVapidDetails,
};
