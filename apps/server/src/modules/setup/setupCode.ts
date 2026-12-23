import { createHash, timingSafeEqual } from 'node:crypto';

import { SETUP_CODE_HEADER } from '@savora/shared';
import type { RequestHandler } from 'express';

import { AppError } from '../../lib/AppError';
import { newPairingCode, normalizePairingCode } from '../../lib/deviceSecret';
import {
  claimTries,
  getClientAddress,
  type TryLimit,
} from '../../lib/rateLimit';

function digest(text: string): Buffer {
  return createHash('sha256').update(normalizePairingCode(text)).digest();
}

/** A new setup code, like the pairing codes: 8 letters and digits nobody mistypes. */
export function newSetupCode(): string {
  return newPairingCode();
}

/**
 * Lets a setup save through only when it carries the code the server printed on the main
 * computer. A null code means setup was already finished when the server started, so nothing
 * gets through. Compared without timing differences, and without caring about case or spaces.
 * A wrong code counts as a try against the sender's address (the right one gives its try back), so
 * the code cannot be guessed by trying again and again.
 */
export function requireSetupCode(
  setupCode: string | null,
  limit: TryLimit,
): RequestHandler {
  return (req, _res, next) => {
    const giveBack = claimTries([[limit, getClientAddress(req)]]);

    const sent = req.get(SETUP_CODE_HEADER) ?? '';
    const right =
      setupCode !== null && timingSafeEqual(digest(sent), digest(setupCode));

    if (!right) {
      throw new AppError(
        403,
        'setup.code_invalid',
        'The setup code is wrong. It is printed on the main computer where the server started.',
      );
    }

    giveBack();
    next();
  };
}
