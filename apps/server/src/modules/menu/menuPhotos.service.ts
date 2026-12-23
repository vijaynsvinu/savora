import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { basename, dirname, join } from 'node:path';

import {
  MENU_PHOTO_MAX_SIDE,
  type IMenuPhotoResult,
  type IStaffContext,
} from '@savora/shared';
import sharp from 'sharp';

import { AppError } from '../../lib/AppError';
import { writeAuditLog } from '../../lib/audit';
import type { TDb } from '../../lib/db';
import { logger } from '../../lib/logger';
import { runInTransaction } from '../../lib/transaction';
import { announceMenuChanged } from './categories.service';
import { toPhotoUrl } from './menuItems.service';

// A phone photo is 12 megapixels or less. This stops a small file that expands to a huge picture.
const MAX_INPUT_PIXELS = 50_000_000;
const ACCEPTED_FORMATS: readonly string[] = ['jpeg', 'png', 'webp'];

function invalidPhoto(): AppError {
  return new AppError(
    400,
    'menu.photo_invalid',
    'That picture could not be used. Send a JPEG, PNG or WebP photo.',
  );
}

/**
 * Turns what was uploaded into the saved picture: the right way up, at most 800 px on each side,
 * as WebP, with no camera data (where it was taken, which phone) because sharp drops it by default.
 * The picture is read by its real content, not by what the sender called it, and an SVG or GIF is
 * refused.
 */
export async function makeMenuPhoto(bytes: Buffer): Promise<Buffer> {
  try {
    const image = sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS });
    const { format } = await image.metadata();

    if (!format || !ACCEPTED_FORMATS.includes(format)) throw invalidPhoto();

    return await image
      .rotate()
      .resize(MENU_PHOTO_MAX_SIDE, MENU_PHOTO_MAX_SIDE, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (error) {
    // Anything the picture reader refuses (cut off, not a picture, too many pixels) is the sender's
    // problem; only our own refusal above is passed on as it is
    throw error instanceof AppError ? error : invalidPhoto();
  }
}

/** Removes a saved photo. A file that is already gone is fine, and a failure only goes to the log. */
async function removePhotoFile(mediaDir: string, photoPath: string | null) {
  if (!photoPath) return;

  try {
    await rm(join(mediaDir, photoPath), { force: true });
  } catch (error) {
    logger.error('Could not remove an old photo file.', error);
  }
}

/**
 * Saves a file by writing it beside its place first, so a half-written photo is never served. The
 * temporary name starts with a dot, which /media does not serve, and it is removed if writing fails.
 */
async function writePhotoFile(
  mediaDir: string,
  photoPath: string,
  bytes: Buffer,
): Promise<void> {
  const target = join(mediaDir, photoPath);

  const partial = join(dirname(target), `.${basename(target)}.part`);

  await mkdir(dirname(target), { recursive: true });

  try {
    await writeFile(partial, bytes);
    await rename(partial, target);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
}

async function setPhotoPath(
  db: TDb,
  actor: IStaffContext,
  itemId: string,
  photoPath: string | null,
): Promise<string | null> {
  return runInTransaction(db, async (tx) => {
    const item = await tx.menuItem.findFirst({
      where: { id: itemId, deletedAt: null },
      select: { photoPath: true },
    });

    if (!item) {
      throw new AppError(404, 'request.not_found', 'We could not find that.');
    }

    await tx.menuItem.update({ where: { id: itemId }, data: { photoPath } });
    await writeAuditLog(tx, {
      branchId: actor.branchId,
      entity: 'menu_item',
      entityId: itemId,
      action: 'menu_item.photo',
      userId: actor.staffId,
      before: { photoUrl: toPhotoUrl(item.photoPath) },
      after: { photoUrl: toPhotoUrl(photoPath) },
    });
    await announceMenuChanged(tx, actor, itemId, {
      kind: 'item',
      ids: [itemId],
    });

    return item.photoPath;
  });
}

/** Saves a new photo for a dish and removes the one it had. */
export async function saveMenuPhoto(
  db: TDb,
  actor: IStaffContext,
  mediaDir: string,
  itemId: string,
  bytes: Buffer,
): Promise<IMenuPhotoResult> {
  const exists = await db.menuItem.count({
    where: { id: itemId, deletedAt: null },
  });

  if (!exists) {
    throw new AppError(404, 'request.not_found', 'We could not find that.');
  }

  const picture = await makeMenuPhoto(bytes);
  // A new name for every upload, so a screen that kept the old picture shows the new one
  // (time, then a random part, so two uploads in the same millisecond cannot share a file)
  const photoPath = `menu/${itemId}-${Date.now().toString(36)}${randomBytes(3).toString('hex')}.webp`;
  let isSaved = false;

  await writePhotoFile(mediaDir, photoPath, picture);

  try {
    const oldPath = await setPhotoPath(db, actor, itemId, photoPath);

    isSaved = true;
    await removePhotoFile(mediaDir, oldPath);
  } finally {
    // The database refused the change, so the new file belongs to nobody
    if (!isSaved) await removePhotoFile(mediaDir, photoPath);
  }

  return { photoUrl: `/media/${photoPath}` };
}

/** Takes the photo off a dish. */
export async function removeMenuPhoto(
  db: TDb,
  actor: IStaffContext,
  mediaDir: string,
  itemId: string,
): Promise<void> {
  const oldPath = await setPhotoPath(db, actor, itemId, null);

  await removePhotoFile(mediaDir, oldPath);
}
