/** Smallest RSA modulus accepted from RSA_PRIVATE_KEY. */
export const MIN_RSA_MODULUS_BITS = 2048;

/** Modulus of the key pair generated when RSA_PRIVATE_KEY is not set. */
export const GENERATED_RSA_MODULUS_BITS = 2048;

/** Redis key holding the generated key pair, shared by every gateway instance. */
export const RSA_KEYPAIR_REDIS_KEY = 'vibe:rsa-keypair';

/** Upper bound on base64 ciphertext accepted from clients (a 4096-bit key gives 684 chars). */
export const MAX_ENCRYPTED_PASSWORD_LENGTH = 2048;

export const PASSWORD_ALGORITHM = 'RSA-OAEP-256';

export const MIN_PASSWORD_LENGTH = 6;

export const ENCRYPTED_PASSWORD_STEPS =
  'Passwords are never sent in plain text. Fetch the PEM public key from GET /api/crypto/public-key, encrypt the UTF-8 password with RSA-OAEP using SHA-256, and send the ciphertext base64-encoded. Encrypt again on every submit. In non-production, POST /api/crypto/encrypt does it for you (Swagger).';
