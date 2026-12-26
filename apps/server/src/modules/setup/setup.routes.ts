import {
  finishSetupBodySchema,
  peopleStepBodySchema,
  sampleMenuBodySchema,
  restaurantStepBodySchema,
  SETUP_STEPS,
  taxStepBodySchema,
} from '@savora/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import type { IRateLimits } from '../../lib/rateLimit';
import {
  finishSetup,
  getSetupStatus,
  saveMenuStep,
  assertSetupOpen,
  savePeopleStep,
  saveRestaurantStep,
  saveTaxStep,
} from './setup.service';
import { requireSetupCode } from './setupCode';

const stepSchema = z.enum(SETUP_STEPS);

/**
 * `setupCode` is what the server printed on the main computer, or null when setup was finished
 * before it started. Setup saves need it, and every one answers 409 once setup is finished.
 */
export function createSetupRouter(
  db: TDb,
  setupCode: string | null,
  limits: IRateLimits,
): Router {
  const router = Router();

  // Checked first, so after setup every setup route says 409 whatever it was sent
  const requireOpen: RequestHandler = async (_req, _res, next) => {
    await assertSetupOpen(db);
    next();
  };
  const guarded = [
    requireOpen,
    requireSetupCode(setupCode, limits.setupByAddress),
  ];

  // Open to everyone: it only says whether setup is finished and which steps are saved
  router.get('/setup/status', async (_req, res) => {
    res.json(await getSetupStatus(db));
  });

  router.put('/setup/steps/:step', ...guarded, async (req, res) => {
    const step = stepSchema.parse(req.params.step);

    if (step === 'restaurant') {
      res.json(
        await saveRestaurantStep(db, restaurantStepBodySchema.parse(req.body)),
      );
    } else if (step === 'tax') {
      res.json(await saveTaxStep(db, taxStepBodySchema.parse(req.body)));
    } else if (step === 'menu') {
      // Only the sample for now: an Excel file is imported after signing in
      sampleMenuBodySchema.parse(req.body);
      res.json(await saveMenuStep(db));
    } else {
      res.json(await savePeopleStep(db, peopleStepBodySchema.parse(req.body)));
    }
  });

  router.post('/setup/finish', ...guarded, async (req, res) => {
    // No body at all is fine: nothing to pair. A body that was not read as JSON is not: setup would
    // close for good without the device it asked for
    const sentBytes =
      Number(req.get('content-length') ?? 0) > 0 ||
      req.get('transfer-encoding') !== undefined;

    if (req.body === undefined && sentBytes) {
      throw new AppError(400, 'validation.failed', 'Send the body as JSON.');
    }

    const body = finishSetupBodySchema.parse(req.body ?? {});

    res.set('Cache-Control', 'no-store');
    res.json(await finishSetup(db, body));
  });

  return router;
}
