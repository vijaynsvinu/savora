import { v7 } from 'uuid';
import { z } from 'zod';

export const uuidSchema = z.uuid();

/** True for any id the API accepts, so a guard with this never disagrees with a Zod schema. */
export function isUuid(value: string): boolean {
  return uuidSchema.safeParse(value).success;
}

/**
 * A new id, as a UUID version 7: the first 48 bits are the time in
 * milliseconds, so ids made later sort after ids made earlier, and a database
 * index on the id stays in creation order. Ids made in the same millisecond
 * still come out in order (the uuid package counts up inside a millisecond).
 *
 * It uses `crypto.getRandomValues`, which works on plain http pages. The
 * `crypto.randomUUID` call does not, and staff open the app over http on the
 * restaurant Wi-Fi. The phone app needs a `crypto.getRandomValues` polyfill.
 */
export function newId(): string {
  return v7();
}

/** When an id made by `newId` was created, read back from the id itself. Null for any other id. */
export function getIdCreatedAt(id: string): Date | null {
  if (!isUuid(id) || id[14] !== '7') return null;

  const milliseconds = Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16);

  return new Date(milliseconds);
}
