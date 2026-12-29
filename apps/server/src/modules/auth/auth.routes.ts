import { passwordSignInBodySchema, pinSignInBodySchema } from '@savora/shared';
import { Router } from 'express';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { getRequestDevice } from '../../lib/deviceAuth';
import {
  getClientAddress,
  runWithTries,
  type IRateLimits,
} from '../../lib/rateLimit';
import {
  listPinPadStaff,
  signInWithPassword,
  signInWithPin,
  signOut,
} from './auth.service';

export function createAuthRouter(
  db: TDb,
  jwtSecret: string,
  { requireStaff, requireDevice }: IRouteAuth,
  limits: IRateLimits,
): Router {
  const router = Router();

  // Only an approved device may see the names and sign a person in with a PIN
  router.get('/auth/pin-pad', requireDevice, async (req, res) => {
    res.json(await listPinPadStaff(db, getRequestDevice(req)));
  });

  router.post('/auth/pin', requireDevice, async (req, res) => {
    const body = pinSignInBodySchema.parse(req.body);

    res.json(await signInWithPin(db, jwtSecret, body, getRequestDevice(req)));
  });

  // The owner's password works from anywhere, so it needs no device. Wrong passwords are counted
  // per address and per username typed (a real one or not), so guessing is stopped either way.
  router.post('/auth/password', async (req, res) => {
    const body = passwordSignInBodySchema.parse(req.body);

    res.json(
      await runWithTries(
        [
          [limits.passwordByAddress, getClientAddress(req)],
          [limits.passwordByName, body.username.toLowerCase()],
        ],
        () => signInWithPassword(db, jwtSecret, body),
      ),
    );
  });

  // Who the token says you are. Handy for a screen that has only the token.
  router.get('/auth/me', requireStaff, (req, res) => {
    res.json(getSignedInStaff(req));
  });

  // Ends the person's sign-in everywhere: this token, any other they hold, and their live connections
  router.post('/auth/sign-out', requireStaff, async (req, res) => {
    await signOut(db, getSignedInStaff(req));
    res.status(204).end();
  });

  return router;
}
