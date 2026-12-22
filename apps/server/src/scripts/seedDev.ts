// Run with: pnpm db:seed
// Adds sample data so you can try the app by hand. Runs only when NODE_ENV is set to
// development or test (the copied .env does that), and refuses on a database that
// already holds a real restaurant.
import { loadEnv } from '../env';
import { createDb } from '../lib/db';
import { SAMPLE, SeedRefusedError, seedDevData } from './seedDevData';

const env = loadEnv();

// An unset NODE_ENV counts as development in the settings, so check what was really set:
// a fresh restaurant computer with no NODE_ENV must not get the public sample passwords
if (!['development', 'test'].includes(process.env.NODE_ENV ?? '')) {
  console.error(
    'The sample data is for trying things out. Set NODE_ENV=development in the .env file to run it.',
  );
  process.exit(1);
}

const db = await createDb(env.DATABASE_URL);

try {
  await seedDevData(db);
} catch (error) {
  if (!(error instanceof SeedRefusedError)) throw error;

  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}

if (process.exitCode === 1) process.exit();

console.info(`Sample data is ready in ${env.DATABASE_URL}

  Branch id   ${SAMPLE.branchId}

  Owner       password sign-in:  ${SAMPLE.owner.username} / ${SAMPLE.owner.password}
              PIN sign-in:       ${SAMPLE.owner.staffId}  PIN ${SAMPLE.owner.pin}
  Cashier     ${SAMPLE.cashier.staffId}  PIN ${SAMPLE.cashier.pin}
  Cook        ${SAMPLE.cook.staffId}  PIN ${SAMPLE.cook.pin}

Run it again any time to put these three people back as they were.`);
