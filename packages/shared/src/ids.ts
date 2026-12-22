import { z } from 'zod';

export const uuidSchema = z.uuid();

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** A new random id. The phone app needs a `crypto.randomUUID` polyfill before it calls this. */
export function newId(): string {
  return globalThis.crypto.randomUUID();
}
