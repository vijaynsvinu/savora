// The server's own certificate for the shop's Wi-Fi (decisions 140, 152, 178). Apps pin its
// public key, so the key is made once and never silently replaced.
import 'reflect-metadata';

import {
  X509Certificate,
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  webcrypto,
  type KeyObject,
} from 'node:crypto';
import {
  chmod,
  mkdir,
  open,
  readFile,
  rename,
  rm,
  stat,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';

import * as x509 from '@peculiar/x509';

import { logger } from './logger';

export const CERT_KEY_FILE = 'server.key';
export const CERT_FILE = 'server.crt';

export interface IServerCertificate {
  key: string;
  cert: string;
  /** SHA-256 of the public key (SPKI DER) as 64 lower-case hex characters. */
  fingerprint: string;
}

// Fixed dates: a box whose clock is wrong on its first start still gets a usable certificate
const VALID_FROM = new Date('2020-01-01T00:00:00Z');
const VALID_TO = new Date('2049-12-31T23:59:59Z');
const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' } as const;

export function getKeyFingerprint(certPem: string | Buffer): string {
  const spki = new X509Certificate(certPem).publicKey.export({
    type: 'spki',
    format: 'der',
  });

  return createHash('sha256').update(spki).digest('hex');
}

/** True when a user other than the owner can get into the folder and read the key. */
export function isKeyOpenToOthers(dirMode: number, keyMode: number): boolean {
  const group = (dirMode & 0o010) !== 0 && (keyMode & 0o040) !== 0;
  const others = (dirMode & 0o001) !== 0 && (keyMode & 0o004) !== 0;

  return group || others;
}

async function readIfThere(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;

    throw error;
  }
}

// Written beside the file and renamed, so a power cut never leaves half a file
async function writeWhole(path: string, content: string): Promise<void> {
  const temporary = `${path}.${randomBytes(6).toString('hex')}.tmp`;
  const file = await open(temporary, 'wx', 0o600);

  try {
    await file.writeFile(content);
    await file.sync();
  } finally {
    await file.close();
  }

  try {
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }

  await syncFolder(dirname(path));
}

// So the new name itself survives a power cut. Windows can't open a folder for this
async function syncFolder(dir: string): Promise<void> {
  if (process.platform === 'win32') return;

  const folder = await open(dir, 'r');

  try {
    await folder.sync();
  } finally {
    await folder.close();
  }
}

// The library is typed for browsers. Node's WebCrypto is the same thing
type TProvider = NonNullable<
  Parameters<typeof x509.X509CertificateGenerator.createSelfSigned>[1]
>;

// Fails on a file another user owns, such as one restored as root. The server can still use it
async function restrict(path: string, mode: number): Promise<void> {
  try {
    await chmod(path, mode);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);

    logger.warn(
      `Could not limit who may read ${path}: ${reason}. Make the server its owner.`,
    );
  }
}

async function makeCertificate(privateKey: KeyObject): Promise<string> {
  const provider = webcrypto as unknown as TProvider;
  const publicDer = createPublicKey(privateKey).export({
    type: 'spki',
    format: 'der',
  });
  const privateDer = privateKey.export({ type: 'pkcs8', format: 'der' });
  const keys = {
    publicKey: await provider.subtle.importKey(
      'spki',
      new Uint8Array(publicDer),
      ALGORITHM,
      true,
      ['verify'],
    ),
    privateKey: await provider.subtle.importKey(
      'pkcs8',
      new Uint8Array(privateDer),
      ALGORITHM,
      false,
      ['sign'],
    ),
  };

  // Positive and never zero: the top bit is off and the next one is on
  const serial = randomBytes(16);
  serial[0] = (serial[0]! & 0x7f) | 0x40;

  const certificate = await x509.X509CertificateGenerator.createSelfSigned(
    {
      serialNumber: serial.toString('hex'),
      name: 'CN=savora.local',
      notBefore: VALID_FROM,
      notAfter: VALID_TO,
      signingAlgorithm: { name: 'ECDSA', hash: 'SHA-256' },
      keys,
      extensions: [
        new x509.BasicConstraintsExtension(false, undefined, true),
        new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true),
        new x509.ExtendedKeyUsageExtension([x509.ExtendedKeyUsage.serverAuth]),
        // No Wi-Fi address: it changes, and the apps check the key, not the name
        new x509.SubjectAlternativeNameExtension([
          { type: 'dns', value: 'savora.local' },
          { type: 'dns', value: 'localhost' },
          { type: 'ip', value: '127.0.0.1' },
        ]),
      ],
    },
    provider,
  );

  return `${certificate.toString('pem')}\n`;
}

/**
 * Reads the certificate and key from `dir`, making them at the first start. A key without a
 * certificate gets a new certificate for the same key, so pairings survive. Anything else that is
 * wrong stops the server: a new key would silently cut off every paired device.
 */
export async function ensureCertificate(
  dir: string,
): Promise<IServerCertificate> {
  const keyPath = join(dir, CERT_KEY_FILE);
  const certPath = join(dir, CERT_FILE);

  await mkdir(dir, { recursive: true, mode: 0o700 });

  let key = await readIfThere(keyPath);
  let cert = await readIfThere(certPath);

  if (key === null && cert !== null) {
    throw new Error(
      `The certificate at ${certPath} has no key (${keyPath}). Restore the key from a backup.`,
    );
  }

  if (key === null) {
    key = generateKeyPairSync('ec', { namedCurve: 'P-256' })
      .privateKey.export({ type: 'pkcs8', format: 'pem' })
      .toString();
    await writeWhole(keyPath, key);
  }

  // Only the server may read the key. Windows ignores this: the installer sets the folder's rights
  await restrict(dir, 0o700);
  await restrict(keyPath, 0o600);

  // Windows reports no such bits
  if (
    process.platform !== 'win32' &&
    isKeyOpenToOthers((await stat(dir)).mode, (await stat(keyPath)).mode)
  ) {
    throw new Error(
      `Other users of this computer can read ${keyPath}. Make the server its owner.`,
    );
  }

  let privateKey: KeyObject;

  try {
    privateKey = createPrivateKey(key);
  } catch {
    throw new Error(
      `The key at ${keyPath} is damaged. Restore it from a backup.`,
    );
  }

  if (cert === null) {
    cert = await makeCertificate(privateKey);
    await writeWhole(certPath, cert);
  }

  let matches: boolean;

  try {
    matches = new X509Certificate(cert).checkPrivateKey(privateKey);
  } catch {
    matches = false;
  }

  if (!matches) {
    throw new Error(
      `The certificate at ${certPath} is damaged or belongs to another key. ` +
        'Delete only the certificate file: a new one is made for the same key.',
    );
  }

  return { key, cert, fingerprint: getKeyFingerprint(cert) };
}
