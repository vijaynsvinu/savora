import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  ALWAYS_SERVED,
  newId,
  type IMenuItemDetail,
  type IMenuPhotoResult,
  type ISignInResponse,
} from '@savora/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createBranch, createStaff } from '../helpers/seed';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;
let mediaDir: string;
let branchId: string;
let ownerToken: string;
let viewerToken: string;
let categoryId: string;
let taxRateId: string;
let stationId: string;

async function call(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

async function json<T>(response: Response): Promise<T> {
  expect(response.status, await response.clone().text()).toBeLessThan(300);

  return (await response.json()) as T;
}

async function signIn(username: string, password: string): Promise<string> {
  const session = await json<ISignInResponse>(
    await call('POST', '/auth/password', { body: { username, password } }),
  );

  return session.token;
}

/** Sends a picture as the request body, the way the screens will. */
function upload(
  itemId: string,
  body: Buffer | string,
  options: { token?: string; type?: string } = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': options.type ?? 'image/jpeg',
  };
  const token = 'token' in options ? options.token : ownerToken;

  if (token) headers.Authorization = `Bearer ${token}`;

  return fetch(`${server.baseUrl}/api/v1/menu-items/${itemId}/photo`, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : new Uint8Array(body),
  });
}

function picture(width: number, height: number, orientation?: number) {
  const image = sharp({
    create: { width, height, channels: 3, background: '#c0392b' },
  }).jpeg();

  return (orientation ? image.withMetadata({ orientation }) : image).toBuffer();
}

let codeNumber = 0;

async function addItem(): Promise<IMenuItemDetail> {
  codeNumber += 1;

  return json<IMenuItemDetail>(
    await call('POST', '/menu-items', {
      token: ownerToken,
      body: {
        id: newId(),
        categoryId,
        code: `P${codeNumber}`,
        name: `Photo dish ${codeNumber}`,
        description: null,
        foodType: 'veg',
        taxRateId,
        stationId,
        serving: ALWAYS_SERVED,
        variants: [
          { id: newId(), name: 'Regular', pricePaise: 5000, isDefault: true },
        ],
        translations: [],
      },
    }),
  );
}

async function fetchMedia(photoUrl: string): Promise<Response> {
  return fetch(`${server.baseUrl}${photoUrl}`);
}

beforeAll(async () => {
  testDb = await createTestDb();
  mediaDir = await mkdtemp(join(tmpdir(), 'savora-media-'));
  server = await startTestServer(
    createTestApp(testDb.db, null, { env: { MEDIA_DIR: mediaDir } }),
  );
  branchId = await createBranch(testDb.db);
  taxRateId = (
    await testDb.db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
  ).id;
  stationId = (
    await testDb.db.station.create({ data: { branchId, name: 'Kitchen' } })
  ).id;
  await createStaff(testDb.db, {
    branchId,
    permissions: ['menu.view', 'menu.manage'],
    account: { username: 'boss', password: 'boss-password-1' },
  });
  await createStaff(testDb.db, {
    branchId,
    permissions: ['menu.view'],
    account: { username: 'viewer', password: 'viewer-password-1' },
  });
  ownerToken = await signIn('boss', 'boss-password-1');
  viewerToken = await signIn('viewer', 'viewer-password-1');
  categoryId = (
    await json<{ id: string }>(
      await call('POST', '/categories', {
        token: ownerToken,
        body: {
          id: newId(),
          parentId: null,
          name: 'Photos',
          colour: null,
          translations: [],
        },
      }),
    )
  ).id;
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
  await rm(mediaDir, { recursive: true, force: true });
});

describe('uploading a dish photo', () => {
  it('makes a big photo smaller, saves it as WebP and serves it under /media', async () => {
    const item = await addItem();
    const saved = await json<IMenuPhotoResult>(
      await upload(item.id, await picture(2000, 1000)),
    );
    const served = await fetchMedia(saved.photoUrl);
    const info = await sharp(
      Buffer.from(await served.arrayBuffer()),
    ).metadata();
    const detail = await json<IMenuItemDetail>(
      await call('GET', `/menu-items/${item.id}`, { token: viewerToken }),
    );

    expect(saved.photoUrl).toMatch(/^\/media\/menu\/.+\.webp$/);
    expect(served.status).toBe(200);
    expect(served.headers.get('content-type')).toBe('image/webp');
    expect(served.headers.get('x-content-type-options')).toBe('nosniff');
    expect(info).toMatchObject({ format: 'webp', width: 800, height: 400 });
    expect(detail.photoUrl).toBe(saved.photoUrl);
  });

  it('does not make a small photo bigger', async () => {
    const item = await addItem();
    const saved = await json<IMenuPhotoResult>(
      await upload(item.id, await picture(120, 60), { type: 'image/jpeg' }),
    );
    const info = await sharp(
      Buffer.from(await (await fetchMedia(saved.photoUrl)).arrayBuffer()),
    ).metadata();

    expect([info.width, info.height]).toEqual([120, 60]);
  });

  it('turns a sideways phone photo the right way up', async () => {
    const item = await addItem();
    // Orientation 6: the phone was held upright, so the picture must be taller than wide
    const saved = await json<IMenuPhotoResult>(
      await upload(item.id, await picture(200, 100, 6)),
    );
    const info = await sharp(
      Buffer.from(await (await fetchMedia(saved.photoUrl)).arrayBuffer()),
    ).metadata();

    expect([info.width, info.height]).toEqual([100, 200]);
  });

  it('keeps no camera data in the saved photo', async () => {
    const item = await addItem();
    const withExif = await sharp({
      create: { width: 50, height: 50, channels: 3, background: '#000' },
    })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'someone, somewhere' } })
      .toBuffer();
    const saved = await json<IMenuPhotoResult>(await upload(item.id, withExif));
    const info = await sharp(
      Buffer.from(await (await fetchMedia(saved.photoUrl)).arrayBuffer()),
    ).metadata();

    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    expect(info.exif).toBeUndefined();
  });

  it('replaces the photo, gives the new one a new address and removes the old file', async () => {
    const item = await addItem();
    const first = await json<IMenuPhotoResult>(
      await upload(item.id, await picture(300, 300)),
    );
    // A new name needs a new millisecond
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await json<IMenuPhotoResult>(
      await upload(item.id, await picture(300, 300)),
    );

    expect(second.photoUrl).not.toBe(first.photoUrl);
    expect((await fetchMedia(second.photoUrl)).status).toBe(200);
    expect(
      existsSync(join(mediaDir, first.photoUrl.replace('/media/', ''))),
    ).toBe(false);
  });

  it('writes an audit row and a menu.changed event', async () => {
    const item = await addItem();
    const saved = await json<IMenuPhotoResult>(
      await upload(item.id, await picture(100, 100)),
    );
    const audit = await testDb.db.auditLog.findFirstOrThrow({
      where: { entityId: item.id, action: 'menu_item.photo' },
    });
    const event = await testDb.db.event.findFirstOrThrow({
      where: { branchId, type: 'menu.changed', entityId: item.id },
      orderBy: { seq: 'desc' },
    });

    expect(JSON.parse(audit.before ?? '{}')).toEqual({ photoUrl: null });
    expect(JSON.parse(audit.after ?? '{}')).toEqual({
      photoUrl: saved.photoUrl,
    });
    expect(JSON.parse(event.payload)).toEqual({ kind: 'item', ids: [item.id] });
  });

  it('puts the photo in the catalogue, and in the dish list', async () => {
    const item = await addItem();
    const saved = await json<IMenuPhotoResult>(
      await upload(item.id, await picture(100, 100)),
    );
    const catalogue = await json<{
      items: { id: string; photoUrl: string | null }[];
    }>(await call('GET', '/menu/catalogue', { token: viewerToken }));
    const rows = await json<{ id: string; photoUrl: string | null }[]>(
      await call('GET', `/menu-items?categoryId=${categoryId}`, {
        token: viewerToken,
      }),
    );

    expect(catalogue.items.find((i) => i.id === item.id)?.photoUrl).toBe(
      saved.photoUrl,
    );
    expect(rows.find((r) => r.id === item.id)?.photoUrl).toBe(saved.photoUrl);
  });
});

describe('refusing a picture that cannot be used', () => {
  it('refuses no body, and a body that is not sent as a picture type', async () => {
    const item = await addItem();
    const empty = await upload(item.id, Buffer.alloc(0));
    const text = await upload(item.id, 'hello', { type: 'text/plain' });

    for (const response of [empty, text]) {
      expect(response.status).toBe(400);
      expect((await readErrorBody(response)).error.code).toBe(
        'menu.photo_invalid',
      );
    }
  });

  it('refuses bytes that are not a picture, a cut-off picture, an SVG and a GIF, whatever they are called', async () => {
    const item = await addItem();
    const whole = await picture(400, 400);
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
    );
    const gif = await sharp({
      create: { width: 10, height: 10, channels: 3, background: '#fff' },
    })
      .gif()
      .toBuffer();
    const bad = [
      Buffer.from('this is not a picture at all'),
      whole.subarray(0, Math.floor(whole.length / 2)),
      svg,
      gif,
    ];

    for (const bytes of bad) {
      const response = await upload(item.id, bytes);

      expect(response.status).toBe(400);
      expect((await readErrorBody(response)).error.code).toBe(
        'menu.photo_invalid',
      );
    }

    const detail = await json<IMenuItemDetail>(
      await call('GET', `/menu-items/${item.id}`, { token: viewerToken }),
    );

    expect(detail.photoUrl).toBeNull();
  });

  it('reads a photo by its content, whatever image type or octet-stream it was sent as', async () => {
    const item = await addItem();
    const bytes = await picture(100, 100);

    for (const type of [
      'image/jpg',
      'image/jpeg',
      'application/octet-stream',
    ]) {
      expect((await upload(item.id, bytes, { type })).status, type).toBe(200);
    }
  });

  it('refuses a picture with far too many pixels', async () => {
    const item = await addItem();
    const huge = await sharp({
      create: { width: 9000, height: 9000, channels: 3, background: '#fff' },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
    const response = await upload(item.id, huge, { type: 'image/png' });

    expect(huge.length).toBeLessThan(8 * 1024 * 1024);
    expect(response.status).toBe(400);
  });

  it('refuses a body over the size limit', async () => {
    const item = await addItem();
    const response = await upload(item.id, Buffer.alloc(9 * 1024 * 1024, 1));

    expect(response.status).toBe(413);
  });
});

describe('who may change a photo, and which dish', () => {
  it('needs a sign-in and menu.manage', async () => {
    const item = await addItem();
    const bytes = await picture(50, 50);

    expect((await upload(item.id, bytes, { token: undefined })).status).toBe(
      401,
    );
    expect((await upload(item.id, bytes, { token: viewerToken })).status).toBe(
      403,
    );
    expect(
      (
        await call('DELETE', `/menu-items/${item.id}/photo`, {
          token: viewerToken,
        })
      ).status,
    ).toBe(403);
  });

  it('answers 404 for a dish that is not there or was removed, and 400 for an id that is not one', async () => {
    const item = await addItem();
    const bytes = await picture(50, 50);

    await call('DELETE', `/menu-items/${item.id}`, { token: ownerToken });

    expect((await upload(newId(), bytes)).status).toBe(404);
    expect((await upload(item.id, bytes)).status).toBe(404);
    expect((await upload('not-an-id', bytes)).status).toBe(400);
  });
});

describe('taking a photo off', () => {
  it('removes the photo and its file, and may be sent again', async () => {
    const item = await addItem();
    const saved = await json<IMenuPhotoResult>(
      await upload(item.id, await picture(100, 100)),
    );
    const removed = await call('DELETE', `/menu-items/${item.id}/photo`, {
      token: ownerToken,
    });
    const again = await call('DELETE', `/menu-items/${item.id}/photo`, {
      token: ownerToken,
    });
    const detail = await json<IMenuItemDetail>(
      await call('GET', `/menu-items/${item.id}`, { token: viewerToken }),
    );

    expect(removed.status).toBe(204);
    expect(again.status).toBe(204);
    expect(detail.photoUrl).toBeNull();
    expect((await fetchMedia(saved.photoUrl)).status).toBe(404);
  });
});

describe('serving /media', () => {
  it('still answers 404 for a missing picture when the web app is served too', async () => {
    const webDir = await mkdtemp(join(tmpdir(), 'savora-web-'));
    const withWeb = await startTestServer(
      createTestApp(testDb.db, null, {
        env: { MEDIA_DIR: mediaDir, WEB_DIST_DIR: webDir },
      }),
    );

    try {
      const response = await fetch(`${withWeb.baseUrl}/media/menu/gone.webp`);

      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toContain('json');
    } finally {
      await withWeb.close();
      await rm(webDir, { recursive: true, force: true });
    }
  });

  it('does not serve a photo that is still being written', async () => {
    const response = await fetch(
      `${server.baseUrl}/media/menu/.something.webp.part`,
    );

    expect(response.status).toBe(404);
  });

  it('answers the JSON 404 for a file that is not there, and does not list the folder', async () => {
    for (const path of [
      '/media/menu/nothing.webp',
      '/media/menu/',
      '/media/',
    ]) {
      const response = await fetch(`${server.baseUrl}${path}`);

      expect(response.status).toBe(404);
      expect((await readErrorBody(response)).error.code).toBe(
        'request.not_found',
      );
    }
  });
});
