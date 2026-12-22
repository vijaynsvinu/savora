import { createHash, randomBytes, randomInt } from 'node:crypto';

// No 0, O, 1, I or L, so a code read off a screen cannot be mistyped for another letter
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

/**
 * A device secret is 32 random bytes, so it cannot be guessed and a fast hash is enough to store it
 * (a slow password hash is for secrets people choose). Only the hash is saved.
 */
export function newDeviceSecret(): string {
  return randomBytes(32).toString('base64url');
}

export function hashDeviceSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** A short code to type or scan once: 8 letters and digits, 31 to the power 8 possible codes. */
export function newPairingCode(): string {
  return Array.from(
    { length: CODE_LENGTH },
    () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
  ).join('');
}

/** A code is compared without caring about case or spaces, because people type it. */
export function normalizePairingCode(code: string): string {
  return code.replace(/[\s-]/g, '').toUpperCase();
}

export function hashPairingCode(code: string): string {
  return createHash('sha256').update(normalizePairingCode(code)).digest('hex');
}
