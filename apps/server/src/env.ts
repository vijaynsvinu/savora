import { isAbsolute, relative, resolve, sep } from 'node:path';

import { z } from 'zod';

const fieldsSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  // The plain http port is for the Cloudflare Tunnel on this computer. Docker sets 0.0.0.0.
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // The health check and, later, the updater. Always on 127.0.0.1 only, which the tunnel never uses.
  INTERNAL_PORT: z.coerce.number().int().min(1).max(65535).default(3002),
  // Phones and counters on the shop's Wi-Fi, with the server's own certificate
  HTTPS_HOST: z.string().min(1).default('0.0.0.0'),
  HTTPS_PORT: z.coerce.number().int().min(1).max(65535).default(3443),
  // Where the certificate and its key are kept. Docker sets /data/cert.
  CERT_DIR: z.string().min(1).default('./data/cert'),
  // false where the server can't see the shop's Wi-Fi address (Docker without host networking)
  DETECT_LOCAL_ADDRESS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  // Answer as savora.local on the shop's Wi-Fi. On in production, off on a developer's computer.
  ANNOUNCE_LOCAL_NAME: z.enum(['true', 'false', '']).optional(),
  DATABASE_URL: z
    .string()
    .startsWith(
      'file:',
      'DATABASE_URL must be a SQLite file URL, like file:./data/savora.db',
    ),
  // Signs the sign-in tokens. A long random text that only the server knows.
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters. See .env.example.'),
  // Addresses of proxies the server trusts to say who the real client is (the Cloudflare Tunnel
  // connector). Empty: the address of the connection itself is used. See .env.example.
  TRUST_PROXY: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    ),
  // Where uploaded photos are kept, with the database in the backups. Docker sets /data/media.
  MEDIA_DIR: z.string().min(1).default('./data/media'),
  WEB_DIST_DIR: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  CORS_ORIGINS: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
    ),
});

function isInside(folder: string, parent: string): boolean {
  const path = relative(resolve(parent), resolve(folder));

  return path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

export const envSchema = fieldsSchema
  // One port cannot serve both: the internal one would take it from the shop
  .refine((env) => env.PORT !== env.INTERNAL_PORT, {
    path: ['INTERNAL_PORT'],
    message: 'INTERNAL_PORT must differ from PORT.',
  })
  .refine((env) => ![env.PORT, env.INTERNAL_PORT].includes(env.HTTPS_PORT), {
    path: ['HTTPS_PORT'],
    message: 'HTTPS_PORT must differ from PORT and INTERNAL_PORT.',
  })
  // Pictures and the web app are sent to anyone who asks, so the key must not be in them
  .refine(
    (env) =>
      ![env.MEDIA_DIR, env.WEB_DIST_DIR].some(
        (served) => served && isInside(env.CERT_DIR, served),
      ),
    {
      path: ['CERT_DIR'],
      message: 'CERT_DIR must not be inside MEDIA_DIR or WEB_DIST_DIR.',
    },
  )
  .transform((env) => ({
    ...env,
    ANNOUNCE_LOCAL_NAME: env.ANNOUNCE_LOCAL_NAME
      ? env.ANNOUNCE_LOCAL_NAME === 'true'
      : env.NODE_ENV === 'production',
  }));

export type Env = z.infer<typeof envSchema>;

/** Reads .env (if present) and the environment, and stops the process on a missing or wrong setting. */
export function loadEnv(): Env {
  try {
    process.loadEnvFile();
  } catch {
    // No .env file: use the real environment.
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Savora cannot start: the environment settings are wrong.');
    for (const issue of parsed.error.issues) {
      console.error(`  ${issue.path.join('.') || '(root)'}: ${issue.message}`);
    }
    console.error('See apps/server/.env.example for every setting.');
    process.exit(1);
  }
  return parsed.data;
}
