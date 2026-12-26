import { X509Certificate, createPrivateKey } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  CERT_FILE,
  CERT_KEY_FILE,
  ensureCertificate,
  isKeyOpenToOthers,
} from '../../src/lib/certificate';

let root: string;
let dir: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'savora-cert-'));
  dir = join(root, 'cert');
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const keyPath = () => join(dir, CERT_KEY_FILE);
const certPath = () => join(dir, CERT_FILE);

describe('ensureCertificate', () => {
  it('makes a P-256 key and a certificate that belong together', async () => {
    const made = await ensureCertificate(dir);
    const certificate = new X509Certificate(made.cert);

    expect(certificate.checkPrivateKey(createPrivateKey(made.key))).toBe(true);
    expect(certificate.verify(certificate.publicKey)).toBe(true);
    expect(certificate.publicKey.asymmetricKeyDetails?.namedCurve).toBe(
      'prime256v1',
    );
    expect(certificate.ca).toBe(false);
    expect(certificate.subjectAltName).toBe(
      'DNS:savora.local, DNS:localhost, IP Address:127.0.0.1',
    );
    expect(made.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it('gives a random positive serial number', async () => {
    const first = new X509Certificate((await ensureCertificate(dir)).cert);
    await rm(dir, { recursive: true });
    const second = new X509Certificate((await ensureCertificate(dir)).cert);

    // 16 bytes with the top bit off, so it reads as positive
    expect(first.serialNumber).toMatch(/^[4-7][0-9A-F]{31}$/);
    expect(second.serialNumber).not.toBe(first.serialNumber);
  });

  it('keeps the same key and certificate over a restart', async () => {
    const first = await ensureCertificate(dir);
    const second = await ensureCertificate(dir);

    expect(second).toEqual(first);
  });

  it('makes a new certificate for the same key when only the certificate is lost', async () => {
    const first = await ensureCertificate(dir);
    await rm(certPath());
    const second = await ensureCertificate(dir);

    expect(second.key).toBe(first.key);
    expect(second.fingerprint).toBe(first.fingerprint);
    expect(second.cert).not.toBe(first.cert);
  });

  it('stops when the key is lost, and makes no new one', async () => {
    await ensureCertificate(dir);
    await rm(keyPath());

    await expect(ensureCertificate(dir)).rejects.toThrow(/has no key/);
    await expect(readFile(keyPath())).rejects.toThrow(/ENOENT/);
  });

  it('stops on a damaged key and leaves it in place', async () => {
    await ensureCertificate(dir);
    await writeFile(keyPath(), 'not a key');

    await expect(ensureCertificate(dir)).rejects.toThrow(/damaged/);
    expect(await readFile(keyPath(), 'utf8')).toBe('not a key');
  });

  it('stops on a certificate that is damaged or belongs to another key', async () => {
    await ensureCertificate(dir);
    const other = await ensureCertificate(join(root, 'other'));

    await writeFile(certPath(), other.cert);
    await expect(ensureCertificate(dir)).rejects.toThrow(/another key/);

    await writeFile(certPath(), 'not a certificate');
    await expect(ensureCertificate(dir)).rejects.toThrow(/damaged/);
  });

  // Windows has no such bits: there the installer sets the folder's rights
  it.skipIf(process.platform === 'win32')(
    'lets only the server read the key',
    async () => {
      await ensureCertificate(dir);

      expect((await stat(dir)).mode & 0o777).toBe(0o700);
      expect((await stat(keyPath())).mode & 0o777).toBe(0o600);
    },
  );
});

describe('isKeyOpenToOthers', () => {
  it('is true only when another user can reach and read the key', () => {
    expect(isKeyOpenToOthers(0o40755, 0o100644)).toBe(true);
    expect(isKeyOpenToOthers(0o40750, 0o100640)).toBe(true);
    // The folder keeps them out, or the file does
    expect(isKeyOpenToOthers(0o40700, 0o100644)).toBe(false);
    expect(isKeyOpenToOthers(0o40755, 0o100600)).toBe(false);
    // The group may enter but only others could read, and the other way round
    expect(isKeyOpenToOthers(0o40710, 0o100604)).toBe(false);
  });
});
