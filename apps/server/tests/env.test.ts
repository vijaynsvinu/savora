import { describe, expect, it } from 'vitest';

import { envSchema } from '../src/env';

const base = {
  DATABASE_URL: 'file:./data/savora.db',
  JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
};

function readIssues(settings: Record<string, string>): string[] {
  const parsed = envSchema.safeParse({ ...base, ...settings });

  return parsed.success
    ? []
    : parsed.error.issues.map((issue) => issue.path.join('.'));
}

describe('the server settings', () => {
  it('keeps the plain port on this computer and https on the Wi-Fi', () => {
    const env = envSchema.parse(base);

    expect(env).toMatchObject({
      HOST: '127.0.0.1',
      HTTPS_HOST: '0.0.0.0',
      HTTPS_PORT: 3443,
      DETECT_LOCAL_ADDRESS: true,
    });
  });

  it('claims the savora.local name in production only, unless told', () => {
    const read = (settings: Record<string, string>) =>
      envSchema.parse({ ...base, ...settings }).ANNOUNCE_LOCAL_NAME;

    expect(read({})).toBe(false);
    expect(read({ NODE_ENV: 'production' })).toBe(true);
    // As the example .env leaves it
    expect(read({ NODE_ENV: 'production', ANNOUNCE_LOCAL_NAME: '' })).toBe(
      true,
    );
    expect(read({ NODE_ENV: 'production', ANNOUNCE_LOCAL_NAME: 'false' })).toBe(
      false,
    );
    expect(read({ ANNOUNCE_LOCAL_NAME: 'true' })).toBe(true);
  });

  it('refuses two uses of one port', () => {
    expect(readIssues({ HTTPS_PORT: '3000' })).toEqual(['HTTPS_PORT']);
    expect(readIssues({ HTTPS_PORT: '3002' })).toEqual(['HTTPS_PORT']);
    expect(readIssues({ PORT: '3002' })).toEqual(['INTERNAL_PORT']);
  });

  it('refuses to keep the key in a folder that is sent to anyone', () => {
    expect(readIssues({ CERT_DIR: './data/media/cert' })).toEqual(['CERT_DIR']);
    expect(readIssues({ CERT_DIR: './data/media' })).toEqual(['CERT_DIR']);
    expect(
      readIssues({ CERT_DIR: './public/cert', WEB_DIST_DIR: './public' }),
    ).toEqual(['CERT_DIR']);
    expect(readIssues({ CERT_DIR: './data/media-cert' })).toEqual([]);
  });
});
