import { defineConfig } from 'prisma/config';

// Prisma 7 does not read .env by itself.
try {
  process.loadEnvFile();
} catch {
  // No .env file: use the real environment.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // The default lets `prisma generate` run in CI without a .env file.
  datasource: { url: process.env.DATABASE_URL ?? 'file:./data/savora.db' },
});
