import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CryptoConfig } from '@vibe-message/config';
import { RedisService } from '@vibe-message/redis';
import { ErrorCodes } from '@vibe-message/shared-constants';
import {
  constants,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  privateDecrypt,
  publicEncrypt,
} from 'crypto';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import {
  GENERATED_RSA_MODULUS_BITS,
  MAX_ENCRYPTED_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  MIN_RSA_MODULUS_BITS,
  RSA_KEYPAIR_REDIS_KEY,
} from '../constants/crypto.constants';

const OAEP = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' } as const;

interface KeyPair {
  privateKey: string;
  publicKey: string;
}

/**
 * Holds the RSA key pair that protects passwords in transit. Clients fetch the
 * public key, encrypt the password with RSA-OAEP (SHA-256) and send base64
 * ciphertext; only the gateway can read it.
 *
 * Keys come from RSA_PRIVATE_KEY (or RSA_PRIVATE_KEY_PATH). Without them a pair
 * is generated once and shared through Redis (SET NX), so every gateway
 * instance and restart uses the same key.
 */
@Injectable()
export class CryptoService implements OnModuleInit {
  private readonly logger = new Logger(CryptoService.name);
  private keys?: KeyPair;

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService
  ) {}

  async onModuleInit(): Promise<void> {
    const config = this.configService.get<CryptoConfig>('crypto');
    this.keys = config?.rsaPrivateKey
      ? this.validateKeyPair(config.rsaPrivateKey, config.rsaPublicKey)
      : await this.loadSharedKeyPair();
  }

  get publicKey(): string {
    return this.requireKeys().publicKey;
  }

  /**
   * Decrypts a client-encrypted password. Returns null for anything that is not
   * valid ciphertext for this key, so login can treat it like a wrong password.
   */
  decryptPassword(encrypted: unknown): string | null {
    if (
      typeof encrypted !== 'string' ||
      !encrypted ||
      encrypted.length > MAX_ENCRYPTED_PASSWORD_LENGTH
    ) {
      return null;
    }
    try {
      const plain = privateDecrypt(
        { key: this.requireKeys().privateKey, ...OAEP },
        Buffer.from(this.normalizeBase64(encrypted), 'base64')
      ).toString('utf8');
      return plain || null;
    } catch {
      return null;
    }
  }

  /** Decrypts a password about to be stored (sign-up, reset, change) and checks its length. */
  requireNewPassword(encrypted: unknown): string {
    const plain = this.requirePassword(encrypted);
    if (plain.length < MIN_PASSWORD_LENGTH) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_WEAK_PASSWORD);
    }
    return plain;
  }

  /** Decrypts a password that must be readable; unreadable input is a 400. */
  requirePassword(encrypted: unknown): string {
    const plain = this.decryptPassword(encrypted);
    if (!plain) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_UNREADABLE_PASSWORD);
    }
    return plain;
  }

  /** Encrypts with the public key (Swagger helper and tests). */
  encryptPassword(plain: string): string {
    return publicEncrypt(
      { key: this.requireKeys().publicKey, ...OAEP },
      Buffer.from(plain, 'utf8')
    ).toString('base64');
  }

  private requireKeys(): KeyPair {
    if (!this.keys) {
      throw new Error('CryptoService used before its key pair was loaded');
    }
    return this.keys;
  }

  private normalizeBase64(value: string): string {
    const normalized = value.trim().replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
    return normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  }

  private async loadSharedKeyPair(): Promise<KeyPair> {
    const client = this.redisService.client;
    const stored = await client.get(RSA_KEYPAIR_REDIS_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as Partial<KeyPair>;
        if (parsed.privateKey) {
          return this.validateKeyPair(parsed.privateKey);
        }
      } catch {
        // Corrupt value: replace it below.
      }
      await client.del(RSA_KEYPAIR_REDIS_KEY);
    }

    const generated = generateKeyPairSync('rsa', {
      modulusLength: GENERATED_RSA_MODULUS_BITS,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    // NX: if another instance stored a pair first, use theirs.
    const written = await client.set(RSA_KEYPAIR_REDIS_KEY, JSON.stringify(generated), 'NX');
    if (written !== 'OK') {
      const winner = await client.get(RSA_KEYPAIR_REDIS_KEY);
      if (winner) {
        return this.validateKeyPair((JSON.parse(winner) as KeyPair).privateKey);
      }
    }
    this.logger.warn(
      'RSA_PRIVATE_KEY is not set: generated a password-encryption key pair and stored it in Redis. Set RSA_PRIVATE_KEY to manage the key yourself.'
    );
    return generated;
  }

  private validateKeyPair(privateKeyPem: string, publicKeyPem?: string): KeyPair {
    const keyObject = createPrivateKey({ key: privateKeyPem, format: 'pem' });
    const bits = keyObject.asymmetricKeyDetails?.modulusLength ?? 0;
    if (keyObject.asymmetricKeyType !== 'rsa' || bits < MIN_RSA_MODULUS_BITS) {
      throw new Error(
        `RSA_PRIVATE_KEY must be an RSA key of at least ${MIN_RSA_MODULUS_BITS} bits.`
      );
    }
    const derivedPublic = createPublicKey(keyObject)
      .export({ type: 'spki', format: 'pem' })
      .toString();
    if (publicKeyPem) {
      const configuredPublic = createPublicKey({ key: publicKeyPem, format: 'pem' })
        .export({ type: 'spki', format: 'pem' })
        .toString();
      if (configuredPublic !== derivedPublic) {
        throw new Error('RSA_PRIVATE_KEY and RSA_PUBLIC_KEY do not form a matching key pair.');
      }
    }
    return { privateKey: privateKeyPem, publicKey: derivedPublic };
  }
}
