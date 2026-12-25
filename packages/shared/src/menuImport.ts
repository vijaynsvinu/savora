import { z } from 'zod';

// Importing a filled menu sheet (docs/specs/menu-import-export.md): the check's answer, the apply
// step's body, and what can be wrong with a row.

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
/** The most dishes one sheet may hold. */
export const MAX_IMPORT_DISH_ROWS = 2000;
/** The most rows on the Sizes or Prices sheet. */
export const MAX_IMPORT_OTHER_ROWS = 10_000;
/** How long a checked sheet waits to be imported. */
export const IMPORT_CHECK_MINUTES = 30;

/**
 * What can be wrong with a row, in plain words. A screen translates by the code; `{value}` is what
 * the cell says.
 */
export const IMPORT_PROBLEMS = {
  unreadable_cell: 'A cell holds a date or an error. Type it again as text.',
  missing_name: 'The name is empty.',
  missing_category: 'The category is empty.',
  bad_category:
    'The category "{value}" cannot be used: up to 3 levels, 60 letters each.',
  unclear_category: 'More than one category is called "{value}".',
  missing_price: 'The price is empty.',
  bad_price: '"{value}" is not a price.',
  missing_food_type: 'The food type is empty. Type Veg, Non-veg or Egg.',
  bad_food_type: '"{value}" is not a food type. Type Veg, Non-veg or Egg.',
  missing_gst: 'The GST % is empty.',
  bad_gst: 'There is no single GST rate of "{value}".',
  missing_station: 'The station is empty.',
  unknown_station: 'There is no single station called "{value}".',
  bad_code: '"{value}" is not a short code: up to 8 letters or digits.',
  repeated_code: 'The code "{value}" is on more than one row.',
  combo_code: 'The code "{value}" belongs to a combo. Combos are not imported.',
  code_needed:
    'A dish called "{value}" exists already. Type its code to change it.',
  unknown_code: 'No dish on the Dishes sheet has the code "{value}".',
  repeated_name:
    'The dish "{value}" is on another row too. Give it a code or remove one.',
  too_many_prices: 'A dish can have {value} branch and order type prices.',
  missing_size: 'The size is empty.',
  unknown_size: 'The dish has no size called "{value}".',
  repeated_row: 'This is on more than one row.',
  unknown_branch: 'There is no branch called "{value}".',
  bad_order_type: '"{value}" is not an order type.',
  price_for_all:
    'A price for all branches and all order types is the price on the Dishes or Sizes sheet.',
  not_your_branch: 'You can change the prices of your own branch only.',
  invalid: '{value}',
} as const;

export type TImportProblemCode = keyof typeof IMPORT_PROBLEMS;

export interface IImportProblem {
  sheet: string;
  /** The row number as Excel shows it. */
  row: number;
  /** The dish's name, or its code, so the person can find it. */
  item: string;
  code: TImportProblemCode;
  message: string;
}

export interface IImportCheck {
  importId: string;
  newCount: number;
  updateCount: number;
  unchangedCount: number;
  /** Dishes left out because of a problem. */
  skippedCount: number;
  /** Categories the import will make, as paths. */
  newCategories: string[];
  problems: IImportProblem[];
}

export interface IImportResult {
  created: number;
  updated: number;
  skipped: number;
}

export const applyImportBodySchema = z.object({
  /** Import the good rows and leave out the dishes with a problem. */
  skipProblems: z.boolean(),
});

export type TApplyImportBody = z.infer<typeof applyImportBodySchema>;
