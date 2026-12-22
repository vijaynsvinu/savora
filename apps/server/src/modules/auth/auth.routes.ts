import { passwordSignInBodySchema, pinSignInBodySchema } from '@savora/shared';
import { Router } from 'express';

import { createAuthenticateStaff } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { createRequireDevice } from '../../lib/deviceAuth';
import {
  listPinPadStaff,
  signInWithPassword,
  signInWithPin,
} from './auth.service';

export function createAuthRouter(db: TDb, jwtSecret: string): Router {
  const router = Router();
  const requireApprovedDevice = createRequireDevice(db);

  // Only an approved device may see the names and sign a person in with a PIN
  router.get('/auth/pin-pad', requireApprovedDevice, async (req, res) => {
    res.json(await listPinPadStaff(db, req.device!));
  });

  router.post('/auth/pin', requireApprovedDevice, async (req, res) => {
    const body = pinSignInBodySchema.parse(req.body);

    res.json(await signInWithPin(db, jwtSecret, body, req.device!));
  });

  // The owner's password works from anywhere, so it needs no device
  router.post('/auth/password', async (req, res) => {
    const body = passwordSignInBodySchema.parse(req.body);

    res.json(await signInWithPassword(db, jwtSecret, body));
  });

  // Who the token says you are. Handy for a screen that has only the token.
  router.get('/auth/me', createAuthenticateStaff(db, jwtSecret), (req, res) => {
    res.json(req.staff);
  });

  return router;
}
