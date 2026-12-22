import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { logger } from '../src/lib/logger';
import { createTestDb, type ITestDb } from './helpers/testDb';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  type ITestServer,
} from './helpers/testApp';

let testDb: ITestDb;
let server: ITestServer;

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('GET /api/v1/health', () => {
  it('says ok when the database answers', async () => {
    const response = await fetch(`${server.baseUrl}/api/v1/health`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: 'ok',
      database: 'ok',
      version: 'test',
    });
  });

  it('says the database is down with a 503 when the query fails', async () => {
    const querySpy = vi
      .spyOn(testDb.db, '$queryRaw')
      .mockRejectedValueOnce(new Error('disk gone'));
    const response = await fetch(`${server.baseUrl}/api/v1/health`);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      status: 'error',
      database: 'down',
    });

    querySpy.mockRestore();
  });
});

describe('the app', () => {
  it('answers a wrong /api/v1 path with the JSON 404', async () => {
    const response = await fetch(`${server.baseUrl}/api/v1/nothing`);

    expect(response.status).toBe(404);
    expect((await readErrorBody(response)).error.code).toBe(
      'request.not_found',
    );
  });

  it('logs one line per request without the query string', async () => {
    const logSpy = vi.spyOn(logger, 'info');

    await fetch(`${server.baseUrl}/api/v1/health?pin=1234`);
    await vi.waitFor(() => expect(logSpy).toHaveBeenCalled());

    const line = String(logSpy.mock.calls[0]?.[0]);

    expect(line).toMatch(/^GET \/api\/v1\/health 200 \d+ms$/);
    expect(line).not.toContain('1234');

    logSpy.mockRestore();
  });
});
