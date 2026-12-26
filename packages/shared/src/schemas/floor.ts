import { z } from 'zod';

import { uuidSchema } from '../ids';
import { tableStatusSchema } from '../status';

export const TABLE_SHAPES = ['square', 'round', 'long'] as const;
export type TTableShape = (typeof TABLE_SHAPES)[number];
export const tableShapeSchema = z.enum(TABLE_SHAPES);

/** Each area's plan is this many plan units, and every table lies inside it. */
export const PLAN_WIDTH = 1000;
export const PLAN_HEIGHT = 600;
export const MAX_TABLE_SEATS = 12;
export const MAX_DINING_AREAS = 20;
export const MAX_DINING_TABLES = 300;

/** A table's size comes with its shape, as in the floor plan editor's prototype. */
export const TABLE_SIZES: Record<
  TTableShape,
  { width: number; height: number }
> = {
  square: { width: 140, height: 110 },
  round: { width: 100, height: 100 },
  long: { width: 210, height: 110 },
};

const planUnit = z.number().int().min(0).max(PLAN_WIDTH);
const areaNameSchema = z.string().trim().min(1).max(40);
const tableLabelSchema = z.string().trim().min(1).max(10);
const seatsSchema = z.number().int().min(1).max(MAX_TABLE_SEATS);

export const diningAreaSchema = z.object({
  id: uuidSchema,
  branchId: uuidSchema,
  name: areaNameSchema,
  sortOrder: z.number().int().min(0),
});

/** Position and size are in plan units, not pixels, so every screen size draws the same plan. */
export const diningTableSchema = z.object({
  id: uuidSchema,
  areaId: uuidSchema,
  label: tableLabelSchema,
  seats: seatsSchema,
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

// The floor plan editor saves the whole plan at once (docs/specs/tables-floor-plan-editor.md)

const planTableBodySchema = z
  .object({
    /** Made on the device for a new table. */
    id: uuidSchema,
    label: tableLabelSchema,
    seats: seatsSchema,
    shape: tableShapeSchema,
    x: planUnit,
    y: planUnit,
  })
  .refine((table) => table.x + TABLE_SIZES[table.shape].width <= PLAN_WIDTH, {
    message: 'The table goes past the right edge of the plan.',
    path: ['x'],
  })
  .refine((table) => table.y + TABLE_SIZES[table.shape].height <= PLAN_HEIGHT, {
    message: 'The table goes past the bottom edge of the plan.',
    path: ['y'],
  });

function isRepeated(values: string[]): boolean {
  return new Set(values).size !== values.length;
}

export const saveFloorPlanBodySchema = z
  .object({
    /** The version the editor opened with. */
    version: z.number().int().min(0),
    areas: z
      .array(
        z.object({
          /** Made on the device for a new area. */
          id: uuidSchema,
          name: areaNameSchema,
          sortOrder: z.number().int().min(0).max(10_000),
          tables: z.array(planTableBodySchema).max(MAX_DINING_TABLES),
        }),
      )
      .max(MAX_DINING_AREAS),
  })
  .superRefine((plan, context) => {
    const tables = plan.areas.flatMap((area) => area.tables);
    const problems: [boolean, string][] = [
      [tables.length > MAX_DINING_TABLES, 'There are too many tables.'],
      [isRepeated(plan.areas.map((area) => area.id)), 'An area is repeated.'],
      [isRepeated(tables.map((table) => table.id)), 'A table is repeated.'],
      [
        isRepeated(tables.map((table) => table.label.toLowerCase())),
        'Two tables have the same name.',
      ],
    ];

    for (const [isWrong, message] of problems) {
      if (isWrong) {
        context.addIssue({ code: 'custom', message, path: ['areas'] });
      }
    }
  });

export type TSaveFloorPlanBody = z.infer<typeof saveFloorPlanBodySchema>;

export interface IPlanTable {
  id: string;
  label: string;
  seats: number;
  shape: TTableShape;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IPlanArea {
  id: string;
  name: string;
  sortOrder: number;
  tables: IPlanTable[];
}

/** The layout only. Status and open orders are on the Tables screen's own route. */
export interface IFloorPlan {
  version: number;
  areas: IPlanArea[];
}
