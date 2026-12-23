import * as fs from 'fs';

import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

/** Accepts PEM with real newlines, escaped "\n" sequences or CRLF. */
export const normalizePem = (value: string): string =>
  value.replace(/\\n/g, '\n').replace(/\r\n?/g, '\n').trim();

const readPem = (inline?: string, filePath?: string): string | undefined => {
  if (inline) {
    return normalizePem(inline);
  }
  if (filePath) {
    return normalizePem(fs.readFileSync(filePath, 'utf8'));
  }
  return undefined;
};

export default registerAs('crypto', () => {
  const env = parseEnvironment();
  return {
    /** Key used to encrypt notification payloads at rest. */
    systemKey: env.VIBE_SYSTEM_KEY,
    /** RSA key pair for passwords in transit; unset = generated once and shared through Redis. */
    rsaPrivateKey: readPem(env.RSA_PRIVATE_KEY, env.RSA_PRIVATE_KEY_PATH),
    rsaPublicKey: readPem(env.RSA_PUBLIC_KEY, env.RSA_PUBLIC_KEY_PATH),
  };
});
