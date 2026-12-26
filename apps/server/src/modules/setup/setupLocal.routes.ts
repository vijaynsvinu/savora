import type { ISetupLocalCode, ISetupQr } from '@savora/shared';
import { Router, type RequestHandler } from 'express';

import { AppError } from '../../lib/AppError';
import type { TDb } from '../../lib/db';
import {
  getAnnouncedAddress,
  type IShopServer,
} from '../devices/devices.service';
import { assertSetupOpen } from './setup.service';

/** The names this computer calls the internal port by. */
const OWN_HOSTS = ['127.0.0.1', 'localhost'];

/**
 * The setup code for this computer itself: the counter app and a box's own screen. These routes are
 * only ever mounted on the internal port (decision 147), never where the shop or the tunnel reach.
 */
export function createSetupLocalRouter(
  db: TDb,
  setupCode: string | null,
  server: IShopServer,
): Router {
  const router = Router();

  // A web page open in a browser on this computer can point its own name at 127.0.0.1 (DNS
  // rebinding) and read the answer. Its requests still carry that name, so only ours are answered.
  const requireOwnHost: RequestHandler = (req, _res, next) => {
    if (!OWN_HOSTS.includes(req.hostname)) {
      throw new AppError(
        403,
        'auth.forbidden',
        'You are not allowed to do this.',
      );
    }

    next();
  };

  // A code of null means setup was finished before the server started
  async function getOpenCode(): Promise<string> {
    await assertSetupOpen(db);

    if (setupCode === null) {
      throw new AppError(
        409,
        'setup.done',
        'Setup is finished. Sign in to change settings.',
      );
    }

    return setupCode;
  }

  router.get('/setup/local-code', requireOwnHost, async (_req, res) => {
    const answer: ISetupLocalCode = { code: await getOpenCode() };

    res.set('Cache-Control', 'no-store').json(answer);
  });

  router.get('/setup/qr', requireOwnHost, async (_req, res) => {
    const code = await getOpenCode();
    const host = await getAnnouncedAddress(db, server.detectAddress);
    const answer: ISetupQr = {
      localUrl: host ? `https://${host}:${server.httpsPort}` : null,
      serverId: server.serverId,
      certFingerprint: server.certFingerprint,
      setupCode: code,
    };

    res.set('Cache-Control', 'no-store').json(answer);
  });

  return router;
}
