import { z } from 'zod';

import { uuidSchema } from '../ids';
import { tableStatusSchema } from '../status';

export const TABLE_SHAPES = ['square', 'round', 'long'] as const;
export type TTableShape = (typeof TABLE_SHAPES)[number];
export const tableShapeSchema = z.enum(TABLE_SHAPES);

const planUnit = z.number().int().min(0).max(10_000);

export const diningAreaSchema = z.object({
  id: uuidSchema,
  branchId: uuidSchema,
  name: z.string().trim().min(1).max(40),
  sortOrder: z.number().int().min(0),
});

/** Position and size are in plan units, not pixels, so every screen size draws the same plan. */
export const diningTableSchema = z.object({
  id: uuidSchema,
  areaId: uuidSchema,
  label: z.string().trim().min(1).max(10),
  seats: z.number().int().min(1).max(50),
  shape: tableShapeSchema,
  x: planUnit,
  y: planUnit,
  width: planUnit.min(1),
  height: planUnit.min(1),
  status: tableStatusSchema,
  currentOrderId: uuidSchema.nullable(),
});

export type TDiningArea = z.infer<typeof diningAreaSchema>;
export type TDiningTable = z.infer<typeof diningTableSchema>;
