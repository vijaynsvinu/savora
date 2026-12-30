import { Router } from 'express';

import type { Env } from './env';
import { createAuthenticateStaff, type IRouteAuth } from './lib/auth';
import type { TDb } from './lib/db';
import { createRequireDevice } from './lib/deviceAuth';
import type { TAddressDetector } from './lib/localAddress';
import { createRateLimits } from './lib/rateLimit';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createBusinessRouter } from './modules/business/business.routes';
import { createDevicesRouter } from './modules/devices/devices.routes';
import { createFloorPlanRouter } from './modules/floor/floorPlan.routes';
import { createHealthRouter } from './modules/health/health.routes';
import { createHelloRouter } from './modules/hello/hello.routes';
import { createMenuRouter } from './modules/menu/menu.routes';
import { createCustomersRouter } from './modules/customers/customers.routes';
import { createBillsRouter } from './modules/bills/bills.routes';
import { createPaymentsRouter } from './modules/payments/payments.routes';
import { createDiscountsRouter } from './modules/discounts/discounts.routes';
import { createOrdersRouter } from './modules/orders/orders.routes';
import { createTablesRouter } from './modules/tables/tables.routes';
import { createPrintingRouter } from './modules/printing/printing.routes';
import { createSettingsRouter } from './modules/settings/settings.routes';
import { createSetupRouter } from './modules/setup/setup.routes';
import { createShiftsRouter } from './modules/shifts/shifts.routes';

interface IApiOptions {
  db: TDb;
  env: Env;
  version: string;
  setupCode: string | null;
  serverId: string;
  certFingerprint: string;
  detectAddress: TAddressDetector;
  /** The clock the wrong-try limits use. Only tests pass one. */
  now?: () => number;
}

/** Everything under /api/v1. A new module adds its router here, in one line. */
export function createApiRouter({
  db,
  env,
  version,
  setupCode,
  serverId,
  certFingerprint,
  detectAddress,
  now,
}: IApiOptions): Router {
  const router = Router();
  // Built once here and handed to every router, so all of them check sign-ins the same way
  const auth: IRouteAuth = {
    requireStaff: createAuthenticateStaff(db, env.JWT_SECRET),
    requireDevice: createRequireDevice(db),
    requireDeviceEvenIfPending: createRequireDevice(db, { allowPending: true }),
  };

  // Wrong tries from outside, counted in memory (docs/specs/everyday-rate-limits.md)
  const limits = createRateLimits(now);

  router.use(createHelloRouter(serverId, version));
  router.use(createHealthRouter(db, version));
  router.use(createAuthRouter(db, env.JWT_SECRET, auth, limits));
  router.use(
    createDevicesRouter(db, auth, limits, {
      serverId,
      certFingerprint,
      httpsPort: env.HTTPS_PORT,
      detectAddress,
    }),
  );
  router.use(createSettingsRouter(db, auth));
  router.use(createBusinessRouter(db, auth));
  router.use(createMenuRouter(db, auth, env.MEDIA_DIR));
  router.use(createFloorPlanRouter(db, auth));
  router.use(createPrintingRouter(db, auth));
  router.use(createShiftsRouter(db, auth));
  router.use(createOrdersRouter(db, auth));
  router.use(createDiscountsRouter(db, auth));
  router.use(createBillsRouter(db, auth));
  router.use(createPaymentsRouter(db, auth));
  router.use(createCustomersRouter(db, auth));
  router.use(createTablesRouter(db, auth));
  router.use(createSetupRouter(db, setupCode, limits));

  return router;
}
