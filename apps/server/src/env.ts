import { z } from 'zod';

const fieldsSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // The health check and, later, the updater. Always on 127.0.0.1 only, which the tunnel never uses.
  INTERNAL_PORT: z.coerce.number().int().min(1).max(65535).default(3002),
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

// One port cannot serve both: the internal one would take it from the shop
const envSchema = fieldsSchema.refine((env) => env.PORT !== env.INTERNAL_PORT, {
  path: ['INTERNAL_PORT'],
  message: 'INTERNAL_PORT must differ from PORT.',
});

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
