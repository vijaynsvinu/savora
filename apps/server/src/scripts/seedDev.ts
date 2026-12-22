// Run with: pnpm db:seed
// Adds sample data so you can try the app by hand. Refuses to run in production,
// and refuses on a database that already holds a real restaurant.
import { loadEnv } from '../env';
import { createDb } from '../lib/db';
import { SAMPLE, SeedRefusedError, seedDevData } from './seedDevData';

const env = loadEnv();

if (env.NODE_ENV === 'production') {
  console.error('The sample data is for trying things out. Not in production.');
  process.exit(1);
}

const db = await createDb(env.DATABASE_URL);

try {
  await seedDevData(db);
} catch (error) {
  await db.$disconnect();

  if (error instanceof SeedRefusedError) {
    console.error(error.message);
    process.exit(1);
  }

  throw error;
}

await db.$disconnect();

console.info(`Sample data is ready in ${env.DATABASE_URL}

  Branch id   ${SAMPLE.branchId}

  Owner       password sign-in:  ${SAMPLE.owner.username} / ${SAMPLE.owner.password}
              PIN sign-in:       ${SAMPLE.owner.staffId}  PIN ${SAMPLE.owner.pin}
  Cashier     ${SAMPLE.cashier.staffId}  PIN ${SAMPLE.cashier.pin}
  Cook        ${SAMPLE.cook.staffId}  PIN ${SAMPLE.cook.pin}

Run it again any time to put these three people back as they were.`);
