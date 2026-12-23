import { api } from '@/utils/api';

/**
 * Encrypts passwords for the auth endpoints. The gateway publishes an RSA public key at
 * `GET /crypto/public-key`; each password is encrypted with RSA-OAEP (SHA-256) and sent as
 * base64, so it never travels in plain text. The key is fetched on every call, so a rotated
 * server key is picked up at once.
 */

interface PublicKeyEnvelope {
  success: boolean;
  data?: { publicKey?: string; algorithm?: string };
}

const KEY_ERROR = 'Could not load the encryption key. Reload the page and try again.';

async function fetchPublicKey(): Promise<string> {
  const { data } = await api.get<PublicKeyEnvelope>('/crypto/public-key');
  const publicKeyPem = data?.data?.publicKey;
  if (!publicKeyPem) {
    throw new Error(KEY_ERROR);
  }
  return publicKeyPem;
}

/** Encrypts one password. */
export async function encryptPassword(password: string): Promise<string> {
  const [encrypted] = await encryptPasswords([password]);
  return encrypted;
}

/** Encrypts several passwords with one key fetch (e.g. current and new password). */
export async function encryptPasswords(passwords: string[]): Promise<string[]> {
  const publicKeyPem = await fetchPublicKey();
  // WebCrypto exists only in secure contexts (https or localhost). Self-hosted installs opened
  // over plain http on a LAN address fall back to node-forge, loaded on demand.
  const encrypt = globalThis.crypto?.subtle ? encryptWithWebCrypto : encryptWithForge;
  return Promise.all(passwords.map((password) => encrypt(publicKeyPem, password)));
}

async function encryptWithWebCrypto(publicKeyPem: string, password: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    'spki',
    pemToArrayBuffer(publicKeyPem),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    key,
    new TextEncoder().encode(password)
  );
  return arrayBufferToBase64(ciphertext);
}

async function encryptWithForge(publicKeyPem: string, password: string): Promise<string> {
  const forge = (await import('node-forge')).default;
  const publicKey = forge.pki.publicKeyFromPem(publicKeyPem);
  const encrypted = publicKey.encrypt(forge.util.encodeUtf8(password), 'RSA-OAEP', {
    md: forge.md.sha256.create(),
    mgf1: { md: forge.md.sha256.create() },
  });
  return forge.util.encode64(encrypted);
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const base64 = pem.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, '').replace(/\s+/g, '');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
