import { payOrderBodySchema } from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { answerFor } from '../bills/bills.routes';
import { payOrder } from './payments.service';

const orderPathSchema = z.object({ orderId: z.uuid() });

export function createPaymentsRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();

  router.post(
    '/orders/:orderId/pay',
    requireStaff,
    requirePermission('payment.take'),
    async (req, res) => {
      const { orderId } = orderPathSchema.parse(req.params);
      const body = payOrderBodySchema.parse(req.body);
      const staff = getSignedInStaff(req);
      const { bill, isRepeat } = await payOrder(db, staff, orderId, body);

      res.status(isRepeat ? 200 : 201).json(answerFor(staff, bill));
    },
  );

  return router;
}
