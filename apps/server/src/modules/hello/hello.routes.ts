import type { IHello } from '@savora/shared';
import { Router } from 'express';

// No phone app is out yet, so every version is accepted. A release will say its own (10.6)
const MIN_APP_VERSION = '0.0.0';
// Things an older server lacks that a newer phone app must hide. None yet
const FEATURES: string[] = [];

/**
 * The light check a phone makes while the logo shows (decision 136). No sign-in and no database, so
 * it answers in a few milliseconds. `/health` is the one that proves the database works.
 */
export function createHelloRouter(serverId: string, version: string): Router {
  const router = Router();
  const hello: IHello = {
    serverId,
    version,
    minAppVersion: MIN_APP_VERSION,
    features: FEATURES,
    // Updates and restores set this when they are built (10.1, 10.2)
    maintenance: false,
  };

  router.get('/hello', (_req, res) => {
    // It says whether the server is reachable right now, so no copy of it may be kept
    res.set('Cache-Control', 'no-store').json(hello);
  });

  return router;
}
