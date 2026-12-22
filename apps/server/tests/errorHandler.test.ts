import express from 'express';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { z } from 'zod';

import { AppError } from '../src/lib/AppError';
import { errorHandler, notFoundHandler } from '../src/lib/errorHandler';
import { logger } from '../src/lib/logger';
import {
  readErrorBody,
  startTestServer,
  type ITestServer,
} from './helpers/testApp';

// A small app with one route for each kind of failure
const app = express();

app.use(express.json());
app.get('/expected', () => {
  throw new AppError(409, 'request.conflict', 'Someone else changed this.');
});
app.get('/zod', () => {
  z.object({ name: z.string().min(1) }).parse({ name: '' });
});
app.get('/text', () => {
  throw 'just some text';
});
app.get('/details', () => {
  throw new AppError(409, 'request.conflict', 'Changed.', { version: 3 });
});
app.get('/bug', async () => {
  throw new Error('secret table name Foo was missing');
});
app.post('/json', (_req, res) => {
  res.json({ ok: true });
});
app.use(notFoundHandler);
app.use(errorHandler);

let server: ITestServer;

beforeAll(async () => {
  server = await startTestServer(app);
});

afterAll(async () => {
  await server.close();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('errorHandler', () => {
  it('answers a thrown string with the JSON 500', async () => {
    const response = await fetch(`${server.baseUrl}/text`);

    expect(response.status).toBe(500);
    expect((await readErrorBody(response)).error.code).toBe('server.internal');
  });

  it('survives being handed null or undefined, instead of crashing', () => {
    for (const nothing of [null, undefined]) {
      const sent: unknown[] = [];
      const res = {
        headersSent: false,
        status: () => res,
        json: (body: unknown) => sent.push(body),
      };

      expect(() =>
        errorHandler(nothing, {} as never, res as never, () => {}),
      ).not.toThrow();
      expect(sent).toHaveLength(1);
    }
  });

  it('sends the details of an AppError with the answer', async () => {
    const response = await fetch(`${server.baseUrl}/details`);
    const body = await readErrorBody(response);

    expect(response.status).toBe(409);
    expect(body.error.details).toEqual({ version: 3 });
  });

  it('sends an AppError with its own status, code and message', async () => {
    const response = await fetch(`${server.baseUrl}/expected`);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: 'request.conflict',
        message: 'Someone else changed this.',
      },
    });
  });

  it('turns a failed Zod check into a 400 that names the field', async () => {
    const response = await fetch(`${server.baseUrl}/zod`);
    const body = await readErrorBody(response);

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('validation.failed');
    expect(body.error.message).toContain('name');
  });

  it('turns a body that is not JSON into a 400', async () => {
    const response = await fetch(`${server.baseUrl}/json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ not json',
    });

    expect(response.status).toBe(400);
    expect((await readErrorBody(response)).error.code).toBe(
      'validation.failed',
    );
  });

  it('hides a bug from the client but logs it', async () => {
    const logSpy = vi.spyOn(logger, 'error');
    const response = await fetch(`${server.baseUrl}/bug`);
    const body = await readErrorBody(response);

    expect(response.status).toBe(500);
    expect(body).toEqual({
      error: { code: 'server.internal', message: 'Something went wrong.' },
    });
    expect(JSON.stringify(body)).not.toContain('secret');
    expect(logSpy).toHaveBeenCalledTimes(1);
  });

  it('does not log an expected error as a failure', async () => {
    const logSpy = vi.spyOn(logger, 'error');

    await fetch(`${server.baseUrl}/expected`);

    expect(logSpy).not.toHaveBeenCalled();
  });

  it('answers a body that is too big with a 413, not a 500', async () => {
    const logSpy = vi.spyOn(logger, 'error');
    const response = await fetch(`${server.baseUrl}/json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'x'.repeat(200_000) }),
    });

    expect(response.status).toBe(413);
    expect((await readErrorBody(response)).error.code).toBe(
      'validation.failed',
    );
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('answers an unknown path with the JSON 404', async () => {
    const response = await fetch(`${server.baseUrl}/nowhere`);

    expect(response.status).toBe(404);
    expect((await readErrorBody(response)).error.code).toBe(
      'request.not_found',
    );
  });
});
