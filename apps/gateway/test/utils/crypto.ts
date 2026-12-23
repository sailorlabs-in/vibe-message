import { constants, publicEncrypt } from 'crypto';

let publicKey: string | undefined;

/** Set by createTestApp once the gateway's key pair is loaded. */
export function setPasswordPublicKey(key: string): void {
  publicKey = key;
}

/**
 * Encrypts a password like the dashboard does (RSA-OAEP, SHA-256, base64) with
 * the gateway's public key, for the password fields of the auth routes.
 */
export function pw(plain: string): string {
  if (!publicKey) {
    throw new Error('pw() called before createTestApp loaded the public key');
  }
  return publicEncrypt(
    { key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    Buffer.from(plain, 'utf8')
  ).toString('base64');
}
