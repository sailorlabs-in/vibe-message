import * as CryptoJS from 'crypto-js';
import { customAlphabet } from 'nanoid';

// Public app ID (short, URL-safe).
const nanoidAppId = customAlphabet(
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  16
);

// Secret key (longer, more secure).
const nanoidSecret = customAlphabet(
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_',
  64
);

export const generateAppId = (): string => `app_${nanoidAppId()}`;

export const generateSecretKey = (): string => `sk_${nanoidSecret()}`;

/**
 * Key used to encrypt notification payloads at rest and the SDK's system
 * payloads. Must match across gateway, worker and existing database rows.
 */
export const SYSTEM_ENCRYPTION_KEY =
  process.env.VIBE_SYSTEM_KEY || 'vibe_sys_k9x2m4p7q1w8e3r5t6y0u2i4o8p1a3s5';

/**
 * Encrypts a payload symmetrically using AES.
 * @param payload The raw JavaScript object or primitive to encrypt.
 * @param secret The secret string acting as the encryption key.
 * @returns The base64 encrypted string.
 */
export function encryptPayload(payload: unknown, secret: string = SYSTEM_ENCRYPTION_KEY): string {
  const jsonString = JSON.stringify(payload);
  return CryptoJS.AES.encrypt(jsonString, secret).toString();
}

/**
 * Decrypts an AES encrypted payload using a secret.
 * @param encryptedPayload Base64 string from the SDK.
 * @param secret The secret string acting as the decryption key.
 * @returns The decrypted value; throws if decryption fails.
 */
export function decryptPayload(
  encryptedPayload: string,
  secret: string = SYSTEM_ENCRYPTION_KEY
): any {
  let decryptedString: string;
  try {
    const bytes = CryptoJS.AES.decrypt(encryptedPayload, secret);
    decryptedString = bytes.toString(CryptoJS.enc.Utf8);
  } catch (error) {
    throw new Error('Invalid or corrupted encrypted payload', { cause: error });
  }
  if (!decryptedString) {
    throw new Error('Invalid or corrupted encrypted payload');
  }
  try {
    return JSON.parse(decryptedString);
  } catch (error) {
    throw new Error('Invalid or corrupted encrypted payload', { cause: error });
  }
}

/** Checks if a payload string is formatted as CryptoJS AES ciphertext. */
export function isPayloadEncrypted(payload: string): boolean {
  if (!payload || typeof payload !== 'string') {
    return false;
  }
  return payload.startsWith('U2FsdGVkX1');
}

/**
 * Encrypts a notification payload for storage in the database.
 * Already encrypted strings are returned as-is.
 */
export function encryptNotificationPayload(
  payload: unknown,
  secret: string = SYSTEM_ENCRYPTION_KEY
): string {
  if (typeof payload === 'string') {
    if (isPayloadEncrypted(payload)) {
      return payload;
    }
    try {
      const parsed: unknown = JSON.parse(payload);
      return encryptPayload(parsed, secret);
    } catch {
      return encryptPayload({ body: payload }, secret);
    }
  }
  return encryptPayload(payload, secret);
}

/**
 * Decrypts a notification payload stored in the database.
 * Falls back to plain JSON parsing for rows written before encryption.
 */
export function decryptNotificationPayload(
  payloadOrCipher: string,
  secret: string = SYSTEM_ENCRYPTION_KEY
): any {
  if (!payloadOrCipher) {
    return {};
  }
  if (isPayloadEncrypted(payloadOrCipher)) {
    try {
      const decrypted: unknown = decryptPayload(payloadOrCipher, secret);
      return typeof decrypted === 'string' ? JSON.parse(decrypted) : decrypted;
    } catch {
      // Fall through to the plain-text handling below.
    }
  }

  try {
    return JSON.parse(payloadOrCipher);
  } catch {
    return { title: 'Notification', body: payloadOrCipher };
  }
}
