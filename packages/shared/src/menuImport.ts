import { z } from 'zod';

// Importing a filled menu sheet (docs/specs/menu-import-export.md): the check's answer in three
// sections (ready, warnings, errors) and what can be said about a row.

export const MAX_IMPORT_FILE_BYTES = 1024 * 1024;
export const sampleMenuBodySchema = z.object({
  template: z.literal('south_indian'),
});

/** The most filled rows in one upload, counted across the Dishes, Sizes and Prices sheets. */
export const MAX_IMPORT_ROWS = 500;
/** How long a checked sheet waits to be imported. */
export const IMPORT_CHECK_MINUTES = 30;

/**
 * The errors: what keeps a row out, in plain words. A screen translates by the code; `{value}` is
 * what the cell says.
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

/** The warnings: the dish is imported, but the person should look at this first. */
export const IMPORT_WARNINGS = {
  new_category: 'A new category "{value}" will be made.',
  price_change:
    'A price changes from {value}. Check it is not a typing mistake.',
  food_type_change: 'The food type changes from {value}.',
  size_renamed: 'The size is renamed from {value}.',
} as const;

export type TImportWarningCode = keyof typeof IMPORT_WARNINGS;

/** A price that doubles or halves is worth a second look. */
export const IMPORT_PRICE_CHANGE_FACTOR = 2;

export type TImportAction = 'new' | 'update';

/** A dish that will be imported as it is. */
export interface IImportRow {
  sheet: string;
  row: number;
  item: string;
  action: TImportAction;
}

/** Something to look at on a dish that will still be imported. */
export interface IImportWarning extends IImportRow {
  code: TImportWarningCode;
  message: string;
}

export interface IImportCheck {
  importId: string;
  /** Dishes that will be added, those with a warning included. */
  newCount: number;
  /** Dishes that will be changed, those with a warning included. */
  updateCount: number;
  unchangedCount: number;
  /** Dishes left out because of an error. */
  errorCount: number;
  /** Categories the import will make, as paths. */
  newCategories: string[];
  ready: IImportRow[];
  warnings: IImportWarning[];
  errors: IImportProblem[];
}

export interface IImportResult {
  created: number;
  updated: number;
  /** Dishes left out because of an error. */
  skipped: number;
}
