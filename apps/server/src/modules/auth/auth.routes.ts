import { passwordSignInBodySchema, pinSignInBodySchema } from '@savora/shared';
import { Router } from 'express';

import { createAuthenticateStaff } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { signInWithPassword, signInWithPin } from './auth.service';

export function createAuthRouter(db: TDb, jwtSecret: string): Router {
  const router = Router();

  router.post('/auth/pin', async (req, res) => {
    const body = pinSignInBodySchema.parse(req.body);

    res.json(await signInWithPin(db, jwtSecret, body));
  });

  router.post('/auth/password', async (req, res) => {
    const body = passwordSignInBodySchema.parse(req.body);

    res.json(await signInWithPassword(db, jwtSecret, body));
  });

  // Who the token says you are. Handy for a screen that has only the token.
  router.get('/auth/me', createAuthenticateStaff(jwtSecret), (req, res) => {
    res.json(req.staff);
  });

  return router;
}
