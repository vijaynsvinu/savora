import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (
  secret: string,
  salt: Buffer,
  keyLength: number,
) => Promise<Buffer>;

const SALT_BYTES = 16;
const KEY_BYTES = 32;

/**
 * Hashes a PIN or password with scrypt and a random salt, as `scrypt$<salt>$<hash>`.
 * A PIN has few possible values, so the hash alone cannot protect it. The lock after three
 * wrong tries does that.
 */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await scryptAsync(secret, salt, KEY_BYTES);

  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifySecret(
  secret: string,
  stored: string,
): Promise<boolean> {
  const [scheme, saltText, keyText] = stored.split('$');

  if (scheme !== 'scrypt' || !saltText || !keyText) return false;

  const expected = Buffer.from(keyText, 'base64url');
  const actual = await scryptAsync(
    secret,
    Buffer.from(saltText, 'base64url'),
    expected.length,
  );

  return timingSafeEqual(actual, expected);
}
