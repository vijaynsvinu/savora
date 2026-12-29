import {
  addDiscountBodySchema,
  removeDiscountBodySchema,
} from '@savora/shared';
import { Router } from 'express';
import { z } from 'zod';

import { getSignedInStaff, type IRouteAuth } from '../../lib/auth';
import type { TDb } from '../../lib/db';
import { requirePermission } from '../../lib/permissions';
import { answerFor } from '../orders/orderReader';
import { addDiscount, removeDiscount } from './discounts.service';

const orderPathSchema = z.object({ orderId: z.uuid() });
const discountPathSchema = z.object({
  orderId: z.uuid(),
  discountId: z.uuid(),
});

export function createDiscountsRouter(
  db: TDb,
  { requireStaff }: IRouteAuth,
): Router {
  const router = Router();
  // Not bill.discount: that would refuse the cashier before a manager could approve
  const canEdit = [requireStaff, requirePermission('bill.edit')];

  router.post('/orders/:orderId/discounts', ...canEdit, async (req, res) => {
    const { orderId } = orderPathSchema.parse(req.params);
    const body = addDiscountBodySchema.parse(req.body);
    const staff = getSignedInStaff(req);
    const { order, isNew } = await addDiscount(db, staff, orderId, body);

    res.status(isNew ? 201 : 200).json(answerFor(staff, order));
  });

  router.post(
    '/orders/:orderId/discounts/:discountId/remove',
    ...canEdit,
    async (req, res) => {
      const { orderId, discountId } = discountPathSchema.parse(req.params);
      const body = removeDiscountBodySchema.parse(req.body);
      const staff = getSignedInStaff(req);
      const order = await removeDiscount(db, staff, orderId, discountId, body);

      res.json(answerFor(staff, order));
    },
  );

  return router;
}
