import { Router } from 'express';

import type { TDb } from '../../lib/db';

/** Says whether the server is up and the database answers. Needs no sign-in. */
export function createHealthRouter(db: TDb, version: string): Router {
  const router = Router();

  router.get('/health', async (_req, res) => {
    // A broken database must show here, not become a 500 from the error handler
    const isDatabaseUp = await db.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    );

    res.status(isDatabaseUp ? 200 : 503).json({
      status: isDatabaseUp ? 'ok' : 'error',
      database: isDatabaseUp ? 'ok' : 'down',
      version,
    });
  });

  return router;
}
