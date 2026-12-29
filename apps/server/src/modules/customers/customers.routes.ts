import {
  lookupCustomerQuerySchema,
  setOrderCustomerBodySchema,
} from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { answerFor } from '../orders/orderReader';
import {
  lookupCustomer,
  removeOrderCustomer,
  setOrderCustomer,
} from './customers.service';

const orderIdSchema = z.uuid();

export function createCustomersRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();
  const canManage = [requireStaff, requirePermission('customer.manage')];

  router.get('/customers/lookup', ...canManage, async (req, res) => {
    const { phone } = lookupCustomerQuerySchema.parse(req.query);

    res.json(await lookupCustomer(db, phone));
  });

  router.put('/orders/:orderId/customer', ...canManage, async (req, res) => {
    const orderId = orderIdSchema.parse(req.params.orderId);
    const body = setOrderCustomerBodySchema.parse(req.body);
    const staff = getSignedInStaff(req);
    const order = await setOrderCustomer(db, staff, orderId, body);

    res.json(answerFor(staff, order));
  });

  router.delete('/orders/:orderId/customer', ...canManage, async (req, res) => {
    const orderId = orderIdSchema.parse(req.params.orderId);
    const staff = getSignedInStaff(req);

    res.json(answerFor(staff, await removeOrderCustomer(db, staff, orderId)));
  });

  return router;
}
