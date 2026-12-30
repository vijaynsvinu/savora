import { calculateBillTotals } from '../money/billTotals';
import { getDefaultRole, type TDefaultRoleKey } from '../rules/roles';
import type {
  TBill,
  TBillDiscount,
  TCustomer,
  TKot,
  TKotLine,
  TOrder,
  TOrderLine,
  TOrderLineChoice,
  TPayment,
  TShift,
} from '../schemas/billing';
import {
  TABLE_SIZES,
  type TDiningArea,
  type TDiningTable,
} from '../schemas/floor';
import {
  resolveVariantPricePaise,
  type TAddon,
  type TAddonGroup,
  type TCategory,
  type TComboChoiceGroup,
  type TComboChoiceOption,
  type TComboComponent,
  type TFoodType,
  type TItemAddonGroup,
  type TItemVariant,
  type TMenuItem,
  type TPriceOverride,
  type TStation,
  type TTaxRate,
} from '../schemas/menu';
import type { TStaffPublic } from '../schemas/staff';
import type { TOrderType, TPaymentMethod } from '../status';

/**
 * SAMPLE DATA, NOT FOR A REAL RESTAURANT. A small South Indian restaurant in
 * Bengaluru with a menu, tables, staff and three closed days of bills, so
 * every feature can be built and tried on data that looks real. The seed
 * script loads the parts whose tables exist; tests use it as shared ground.
 * The ids are fixed, so guides and tests can name them. The business, branch
 * and the first three staff match apps/server/src/scripts/seedDevData.ts.
 * docs/rules/sample-restaurant.md describes it in words.
 */

/** A fixed, valid v4 id: kind is a 2 digit group, n a running number. */
export const sampleId = (kind: number, n: number): string =>
  `00000000-0000-4000-8000-${String(kind).padStart(2, '0')}${String(n).padStart(10, '0')}`;

const ID_KIND = {
  tax: 10,
  station: 11,
  category: 12,
  item: 13,
  variant: 14,
  addonGroup: 15,
  addon: 16,
  override: 17,
  comboComponent: 18,
  comboGroup: 19,
  comboOption: 20,
  area: 21,
  table: 22,
  customer: 23,
  shift: 30,
  order: 31,
  line: 32,
  kot: 33,
  kotLine: 34,
  bill: 35,
  payment: 36,
  discount: 37,
  lineChoice: 40,
} as const;

// ---- Business and branch ----

export const sampleBusiness = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Savora Sample Kitchen',
  // A made-up GSTIN in the right shape (29 is Karnataka). Never print it on a real bill.
  gstin: '29ABCDE1234F1Z5',
} as const;

export const sampleBranch = {
  id: '00000000-0000-4000-8000-000000000002',
  businessId: sampleBusiness.id,
  name: 'Indiranagar',
  code: 'MN',
  address: '12, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038',
  stateCode: '29',
  gstin: sampleBusiness.gstin,
  // A made-up 14 digit FSSAI number. Never print it on a real bill.
  fssaiNo: '11223344556677',
  phone: '9800000000',
  isMain: true,
} as const;

// ---- Roles and staff ----

const ROLE_IDS: Record<TDefaultRoleKey, string> = {
  owner: '00000000-0000-4000-8000-000000000201',
  cashier: '00000000-0000-4000-8000-000000000202',
  cook: '00000000-0000-4000-8000-000000000203',
  manager: '00000000-0000-4000-8000-000000000204',
  captain: '00000000-0000-4000-8000-000000000205',
  helper: '00000000-0000-4000-8000-000000000206',
};

export const sampleRoles = (Object.keys(ROLE_IDS) as TDefaultRoleKey[]).map(
  (key) => ({
    id: ROLE_IDS[key],
    key,
    name: getDefaultRole(key).name,
    permissions: getDefaultRole(key).permissions,
  }),
);

const staff = (
  n: number,
  role: TDefaultRoleKey,
  name: string,
  staffCode: string,
  phone: string | null,
  joinedOn: string,
): TStaffPublic => ({
  id: `00000000-0000-4000-8000-000000000${100 + n}`,
  branchId: sampleBranch.id,
  roleId: ROLE_IDS[role],
  name,
  staffCode,
  phone,
  status: 'active',
  joinedOn,
});

export const sampleStaff: readonly TStaffPublic[] = [
  staff(1, 'owner', 'Owner', 'OWN-1', '9800000001', '2024-04-01'),
  staff(2, 'cashier', 'Asha', 'CSH-1', '9800000002', '2024-06-10'),
  staff(3, 'cook', 'Ravi', 'CK-1', '9800000003', '2024-06-10'),
  staff(4, 'manager', 'Meena R', 'MGR-1', '9800000004', '2024-05-01'),
  staff(5, 'captain', 'Imran K', 'CPT-1', '9800000005', '2025-01-15'),
  staff(6, 'captain', 'Divya S', 'CPT-2', '9800000006', '2025-08-01'),
  staff(7, 'cook', 'Lakshmi', 'CK-2', '9800000007', '2025-02-20'),
  staff(8, 'helper', 'Suresh', 'HLP-1', null, '2025-03-01'),
];

/** PINs for trying the app by hand only. The seed hashes them; nothing else may use them. */
export const sampleStaffPins: Readonly<Record<string, string>> = {
  'OWN-1': '1111',
  'CSH-1': '1234',
  'CK-1': '5678',
  'MGR-1': '2222',
  'CPT-1': '3333',
  'CPT-2': '4444',
  'CK-2': '5555',
  'HLP-1': '6666',
};

const staffByCode = (code: string): TStaffPublic => {
  const person = sampleStaff.find((candidate) => candidate.staffCode === code);

  if (!person) throw new Error(`No sample staff ${code}`);

  return person;
};

// ---- Tax, stations and menu ----

export const sampleTaxRates: readonly TTaxRate[] = [
  { id: sampleId(ID_KIND.tax, 1), name: 'GST 5%', rateBp: 500 },
];

const GST_5 = sampleTaxRates[0]!.id;

export const sampleStations: readonly TStation[] = [
  {
    id: sampleId(ID_KIND.station, 1),
    branchId: sampleBranch.id,
    name: 'Main kitchen',
    printerId: null,
    backupPrinterId: null,
  },
  {
    id: sampleId(ID_KIND.station, 2),
    branchId: sampleBranch.id,
    name: 'Tandoor',
    printerId: null,
    backupPrinterId: null,
  },
  {
    id: sampleId(ID_KIND.station, 3),
    branchId: sampleBranch.id,
    name: 'Beverages',
    printerId: null,
    backupPrinterId: null,
  },
];

const STATION = {
  main: sampleStations[0]!.id,
  tandoor: sampleStations[1]!.id,
  drinks: sampleStations[2]!.id,
};

const CATEGORY_NAMES = [
  'South Indian',
  'North Indian',
  'Rice and biryani',
  'Breads',
  'Beverages',
  'Desserts',
  'Combos',
] as const;

export const sampleCategories: readonly TCategory[] = CATEGORY_NAMES.map(
  (name, index) => ({
    id: sampleId(ID_KIND.category, index + 1),
    parentId: null,
    name,
    sortOrder: index,
    colour: null,
  }),
);

const categoryId = (name: (typeof CATEGORY_NAMES)[number]): string =>
  sampleCategories.find((category) => category.name === name)!.id;

interface IDishSpec {
  code: string;
  name: string;
  category: (typeof CATEGORY_NAMES)[number];
  foodType: TFoodType;
  station: keyof typeof STATION;
  variants: readonly (readonly [string, number])[];
  isCombo?: boolean;
}

const DISHES: readonly IDishSpec[] = [
  {
    code: 'IDL',
    name: 'Idli (2 pcs)',
    category: 'South Indian',
    foodType: 'veg',
    station: 'main',
    variants: [['Regular', 4000]],
  },
  {
    code: 'VDA',
    name: 'Medu Vada',
    category: 'South Indian',
    foodType: 'veg',
    station: 'main',
    variants: [['Regular', 3500]],
  },
  {
    code: 'MDS',
    name: 'Masala Dosa',
    category: 'South Indian',
    foodType: 'veg',
    station: 'main',
    variants: [['Regular', 8000]],
  },
  {
    code: 'RVD',
    name: 'Rava Dosa',
    category: 'South Indian',
    foodType: 'veg',
    station: 'main',
    variants: [['Regular', 9000]],
  },
  {
    code: 'PBM',
    name: 'Paneer Butter Masala',
    category: 'North Indian',
    foodType: 'veg',
    station: 'main',
    variants: [
      ['Half', 14000],
      ['Full', 24000],
    ],
  },
  {
    code: 'DAL',
    name: 'Dal Tadka',
    category: 'North Indian',
    foodType: 'veg',
    station: 'main',
    variants: [['Regular', 15000]],
  },
  {
    code: 'CHC',
    name: 'Chicken Curry',
    category: 'North Indian',
    foodType: 'non_veg',
    station: 'main',
    variants: [
      ['Half', 16000],
      ['Full', 28000],
    ],
  },
  {
    code: 'VBR',
    name: 'Veg Biryani',
    category: 'Rice and biryani',
    foodType: 'veg',
    station: 'main',
    variants: [['Regular', 18000]],
  },
  {
    code: 'CBR',
    name: 'Chicken Biryani',
    category: 'Rice and biryani',
    foodType: 'non_veg',
    station: 'main',
    variants: [
      ['Half', 16000],
      ['Full', 26000],
    ],
  },
  {
    code: 'EBR',
    name: 'Egg Biryani',
    category: 'Rice and biryani',
    foodType: 'egg',
    station: 'main',
    variants: [['Regular', 19000]],
  },
  {
    code: 'BNA',
    name: 'Butter Naan',
    category: 'Breads',
    foodType: 'veg',
    station: 'tandoor',
    variants: [['Regular', 4500]],
  },
  {
    code: 'TRT',
    name: 'Tandoori Roti',
    category: 'Breads',
    foodType: 'veg',
    station: 'tandoor',
    variants: [['Regular', 2500]],
  },
  {
    code: 'FCF',
    name: 'Filter Coffee',
    category: 'Beverages',
    foodType: 'veg',
    station: 'drinks',
    variants: [['Regular', 3000]],
  },
  {
    code: 'MSL',
    name: 'Mango Lassi',
    category: 'Beverages',
    foodType: 'veg',
    station: 'drinks',
    variants: [['Regular', 7000]],
  },
  {
    code: 'MTC',
    name: 'Masala Chai',
    category: 'Beverages',
    foodType: 'veg',
    station: 'drinks',
    variants: [['Regular', 2500]],
  },
  {
    code: 'GJM',
    name: 'Gulab Jamun (2 pcs)',
    category: 'Desserts',
    foodType: 'veg',
    station: 'main',
    variants: [['Regular', 5000]],
  },
  {
    code: 'SBC',
    name: 'South Indian Breakfast',
    category: 'Combos',
    foodType: 'veg',
    station: 'main',
    variants: [['Regular', 12000]],
    isCombo: true,
  },
  {
    code: 'THL',
    name: 'Veg Thali',
    category: 'Combos',
    foodType: 'veg',
    station: 'main',
    variants: [['Regular', 19900]],
    isCombo: true,
  },
];

export const sampleMenuItems: readonly TMenuItem[] = DISHES.map(
  (dish, index) => ({
    id: sampleId(ID_KIND.item, index + 1),
    categoryId: categoryId(dish.category),
    code: dish.code,
    name: dish.name,
    foodType: dish.foodType,
    taxRateId: GST_5,
    stationId: STATION[dish.station],
    isCombo: dish.isCombo ?? false,
  }),
);

export const sampleVariants: readonly TItemVariant[] = DISHES.flatMap(
  (dish, dishIndex) =>
    dish.variants.map(([name, pricePaise], variantIndex) => ({
      id: sampleId(ID_KIND.variant, (dishIndex + 1) * 10 + variantIndex + 1),
      itemId: sampleMenuItems[dishIndex]!.id,
      name,
      pricePaise,
    })),
);

/** Finds a variant by short code and variant name, like `sampleVariant('PBM', 'Full')`. */
export const sampleVariant = (code: string, name = 'Regular'): TItemVariant => {
  const item = sampleMenuItems.find((candidate) => candidate.code === code);
  const variant = sampleVariants.find(
    (candidate) => candidate.itemId === item?.id && candidate.name === name,
  );

  if (!item || !variant) throw new Error(`No sample dish ${code} ${name}`);

  return variant;
};

export const sampleAddonGroups: readonly TAddonGroup[] = [
  {
    id: sampleId(ID_KIND.addonGroup, 1),
    name: 'Dosa extras',
    minPick: 0,
    maxPick: 3,
  },
];

export const sampleAddons: readonly TAddon[] = [
  {
    id: sampleId(ID_KIND.addon, 1),
    groupId: sampleAddonGroups[0]!.id,
    name: 'Ghee',
    pricePaise: 2000,
  },
  {
    id: sampleId(ID_KIND.addon, 2),
    groupId: sampleAddonGroups[0]!.id,
    name: 'Extra butter',
    pricePaise: 1500,
  },
  {
    id: sampleId(ID_KIND.addon, 3),
    groupId: sampleAddonGroups[0]!.id,
    name: 'Cheese',
    pricePaise: 2500,
  },
];

export const sampleItemAddonGroups: readonly TItemAddonGroup[] = [
  'MDS',
  'RVD',
].map((code) => ({
  itemId: sampleMenuItems.find((item) => item.code === code)!.id,
  groupId: sampleAddonGroups[0]!.id,
}));

/** Parcel costs ₹10 more for a full biryani (the box), at any branch. */
export const samplePriceOverrides: readonly TPriceOverride[] = [
  {
    id: sampleId(ID_KIND.override, 1),
    variantId: sampleVariant('CBR', 'Full').id,
    branchId: null,
    orderType: 'parcel',
    pricePaise: 27000,
  },
];

const comboItemId = (code: string): string =>
  sampleMenuItems.find((item) => item.code === code)!.id;

export const sampleComboComponents: readonly TComboComponent[] = [
  {
    id: sampleId(ID_KIND.comboComponent, 1),
    comboItemId: comboItemId('SBC'),
    variantId: sampleVariant('IDL').id,
    quantity: 1,
  },
  {
    id: sampleId(ID_KIND.comboComponent, 2),
    comboItemId: comboItemId('SBC'),
    variantId: sampleVariant('VDA').id,
    quantity: 1,
  },
  {
    id: sampleId(ID_KIND.comboComponent, 3),
    comboItemId: comboItemId('THL'),
    variantId: sampleVariant('BNA').id,
    quantity: 2,
  },
  {
    id: sampleId(ID_KIND.comboComponent, 4),
    comboItemId: comboItemId('THL'),
    variantId: sampleVariant('GJM').id,
    quantity: 1,
  },
];

export const sampleComboChoiceGroups: readonly TComboChoiceGroup[] = [
  {
    id: sampleId(ID_KIND.comboGroup, 1),
    comboItemId: comboItemId('SBC'),
    name: 'Choose a drink',
    minPick: 1,
    maxPick: 1,
    sortOrder: 0,
  },
  {
    id: sampleId(ID_KIND.comboGroup, 2),
    comboItemId: comboItemId('THL'),
    name: 'Choose a curry',
    minPick: 1,
    maxPick: 1,
    sortOrder: 0,
  },
  {
    id: sampleId(ID_KIND.comboGroup, 3),
    comboItemId: comboItemId('THL'),
    name: 'Add a drink',
    minPick: 0,
    maxPick: 1,
    sortOrder: 1,
  },
];

const [DRINK_GROUP, CURRY_GROUP, THALI_DRINK_GROUP] =
  sampleComboChoiceGroups.map((group) => group.id) as [string, string, string];

export const sampleComboChoiceOptions: readonly TComboChoiceOption[] = [
  {
    id: sampleId(ID_KIND.comboOption, 1),
    groupId: DRINK_GROUP,
    variantId: sampleVariant('FCF').id,
    extraPricePaise: 0,
  },
  {
    id: sampleId(ID_KIND.comboOption, 2),
    groupId: DRINK_GROUP,
    variantId: sampleVariant('MTC').id,
    extraPricePaise: 0,
  },
  {
    id: sampleId(ID_KIND.comboOption, 3),
    groupId: DRINK_GROUP,
    variantId: sampleVariant('MSL').id,
    extraPricePaise: 3000,
  },
  {
    id: sampleId(ID_KIND.comboOption, 4),
    groupId: CURRY_GROUP,
    variantId: sampleVariant('PBM', 'Half').id,
    extraPricePaise: 0,
  },
  {
    id: sampleId(ID_KIND.comboOption, 5),
    groupId: CURRY_GROUP,
    variantId: sampleVariant('DAL').id,
    extraPricePaise: 0,
  },
  {
    id: sampleId(ID_KIND.comboOption, 6),
    groupId: THALI_DRINK_GROUP,
    variantId: sampleVariant('MSL').id,
    extraPricePaise: 3000,
  },
  {
    id: sampleId(ID_KIND.comboOption, 7),
    groupId: THALI_DRINK_GROUP,
    variantId: sampleVariant('MTC').id,
    extraPricePaise: 0,
  },
];

// ---- Floor plan ----

export const sampleAreas: readonly TDiningArea[] = [
  {
    id: sampleId(ID_KIND.area, 1),
    branchId: sampleBranch.id,
    name: 'Main hall',
    sortOrder: 0,
  },
  {
    id: sampleId(ID_KIND.area, 2),
    branchId: sampleBranch.id,
    name: 'Family room',
    sortOrder: 1,
  },
  {
    id: sampleId(ID_KIND.area, 3),
    branchId: sampleBranch.id,
    name: 'Outside',
    sortOrder: 2,
  },
];

const TABLE_SPECS: readonly (readonly [
  number,
  string,
  number,
  TDiningTable['shape'],
])[] = [
  [0, 'T1', 2, 'square'],
  [0, 'T2', 2, 'square'],
  [0, 'T3', 4, 'square'],
  [0, 'T4', 4, 'square'],
  [0, 'T5', 4, 'round'],
  [0, 'T6', 4, 'round'],
  [0, 'T7', 6, 'long'],
  [0, 'T8', 6, 'long'],
  [1, 'F1', 4, 'square'],
  [1, 'F2', 4, 'square'],
  [1, 'F3', 6, 'long'],
  [1, 'F4', 8, 'long'],
  [2, 'O1', 2, 'round'],
  [2, 'O2', 2, 'round'],
];

export const sampleTables: readonly TDiningTable[] = TABLE_SPECS.map(
  ([area, label, seats, shape], index) => {
    // Its place among the tables of its own area: four to a row
    const place = TABLE_SPECS.slice(0, index).filter(
      ([other]) => other === area,
    ).length;

    return {
      id: sampleId(ID_KIND.table, index + 1),
      areaId: sampleAreas[area]!.id,
      label,
      seats,
      shape,
      x: (place % 4) * 250 + 20,
      y: Math.floor(place / 4) * 220 + 50,
      ...TABLE_SIZES[shape],
      status: 'free',
      currentOrderId: null,
    };
  },
);

const tableByLabel = (label: string): TDiningTable =>
  sampleTables.find((table) => table.label === label)!;

// ---- Customers ----

const CUSTOMER_BASE: readonly TCustomer[] = [
  {
    id: sampleId(ID_KIND.customer, 1),
    phone: '9811111111',
    name: 'Kiran',
    visitCount: 0,
    pointsBalance: 0,
    lastVisitAt: null,
  },
  {
    id: sampleId(ID_KIND.customer, 2),
    phone: '9822222222',
    name: 'Farah',
    visitCount: 0,
    pointsBalance: 0,
    lastVisitAt: null,
  },
  {
    id: sampleId(ID_KIND.customer, 3),
    phone: '9833333333',
    name: null,
    visitCount: 0,
    pointsBalance: 0,
    lastVisitAt: null,
  },
  {
    id: sampleId(ID_KIND.customer, 4),
    phone: '9844444444',
    name: 'Rahul',
    visitCount: 0,
    pointsBalance: 0,
    lastVisitAt: null,
  },
  {
    id: sampleId(ID_KIND.customer, 5),
    phone: '9855555555',
    name: 'Neha',
    visitCount: 0,
    pointsBalance: 0,
    lastVisitAt: null,
  },
];

// ---- Three closed days of bills ----

type TDishPick = readonly [code: string, quantity: number, variant?: string];

interface IBillSpec {
  /** Local time in India, HH:MM. */
  at: string;
  type: TOrderType;
  table?: string;
  guests?: number;
  by: string;
  dishes: readonly TDishPick[];
  /** A combo line with the option ids picked (index into sampleComboChoiceOptions). */
  combos?: readonly (readonly [
    code: string,
    quantity: number,
    options: readonly number[],
  ])[];
  billDiscount?: {
    type: 'percent' | 'flat';
    value: number;
    reason: string;
    by: string;
  };
  pay: TPaymentMethod | 'split';
  customer?: number;
  /** A delivery also names its customer, whose phone and name go on the order. */
  delivery?: { address: string };
  cancel?: { reason: string; by: string };
}

interface IDaySpec {
  date: string;
  openingCashPaise: number;
  /** The cash counted at day close minus what was expected. Negative is short. */
  countedDifferencePaise: number;
  bills: readonly IBillSpec[];
}

const DAYS: readonly IDaySpec[] = [
  {
    date: '2026-12-19',
    openingCashPaise: 300_000,
    countedDifferencePaise: 0,
    bills: [
      {
        at: '08:10',
        type: 'token',
        by: 'CSH-1',
        dishes: [
          ['MDS', 1],
          ['FCF', 1],
        ],
        pay: 'cash',
      },
      {
        at: '08:25',
        type: 'token',
        by: 'CSH-1',
        dishes: [],
        combos: [['SBC', 2, [0]]],
        pay: 'upi',
      },
      {
        at: '09:05',
        type: 'parcel',
        by: 'CSH-1',
        dishes: [
          ['IDL', 2],
          ['VDA', 2],
        ],
        pay: 'cash',
      },
      {
        at: '12:40',
        type: 'table',
        table: 'T3',
        guests: 3,
        by: 'CPT-1',
        dishes: [
          ['VBR', 1],
          ['PBM', 1, 'Full'],
          ['BNA', 4],
          ['MSL', 2],
        ],
        pay: 'card',
        customer: 0,
      },
      {
        at: '13:05',
        type: 'table',
        table: 'T7',
        guests: 6,
        by: 'CPT-1',
        dishes: [],
        combos: [
          ['THL', 4, [3]],
          ['THL', 2, [4, 5]],
        ],
        pay: 'split',
      },
      {
        at: '13:30',
        type: 'parcel',
        by: 'CSH-1',
        dishes: [['CBR', 2, 'Full']],
        pay: 'upi',
      },
      {
        at: '19:45',
        type: 'table',
        table: 'F2',
        guests: 4,
        by: 'CPT-1',
        dishes: [
          ['CHC', 1, 'Full'],
          ['CBR', 1, 'Full'],
          ['TRT', 4],
          ['GJM', 2],
        ],
        pay: 'upi',
        customer: 1,
      },
      {
        at: '20:30',
        type: 'delivery',
        by: 'CSH-1',
        dishes: [
          ['EBR', 2],
          ['MTC', 2],
        ],
        pay: 'cash',
        customer: 3,
        delivery: { address: '4th Cross, HAL 2nd Stage, Bengaluru' },
      },
    ],
  },
  {
    date: '2026-12-20',
    openingCashPaise: 300_000,
    countedDifferencePaise: -2000,
    bills: [
      {
        at: '08:05',
        type: 'token',
        by: 'CSH-1',
        dishes: [
          ['IDL', 1],
          ['VDA', 1],
          ['FCF', 2],
        ],
        pay: 'cash',
      },
      {
        at: '08:40',
        type: 'token',
        by: 'CSH-1',
        dishes: [
          ['RVD', 2],
          ['MTC', 2],
        ],
        pay: 'cash',
      },
      {
        at: '12:55',
        type: 'table',
        table: 'T5',
        guests: 2,
        by: 'CPT-2',
        dishes: [
          ['DAL', 1],
          ['TRT', 4],
          ['VBR', 1],
        ],
        pay: 'upi',
      },
      {
        at: '13:20',
        type: 'table',
        table: 'F4',
        guests: 8,
        by: 'CPT-1',
        dishes: [
          ['CBR', 4, 'Full'],
          ['PBM', 2, 'Full'],
          ['BNA', 8],
          ['MSL', 4],
          ['GJM', 4],
        ],
        billDiscount: {
          type: 'percent',
          value: 1000,
          reason: 'Regular customer',
          by: 'MGR-1',
        },
        pay: 'card',
        customer: 1,
      },
      {
        at: '14:10',
        type: 'parcel',
        by: 'CSH-1',
        dishes: [
          ['VBR', 2],
          ['GJM', 1],
        ],
        pay: 'cash',
        cancel: { reason: 'Customer changed their mind', by: 'MGR-1' },
      },
      {
        at: '20:15',
        type: 'table',
        table: 'T1',
        guests: 2,
        by: 'CPT-2',
        dishes: [
          ['MDS', 2],
          ['MSL', 2],
        ],
        pay: 'cash',
        customer: 2,
      },
    ],
  },
  {
    date: '2026-12-21',
    openingCashPaise: 300_000,
    countedDifferencePaise: 0,
    bills: [
      {
        at: '08:15',
        type: 'token',
        by: 'CSH-1',
        dishes: [],
        combos: [
          ['SBC', 1, [2]],
          ['SBC', 1, [1]],
        ],
        pay: 'upi',
      },
      {
        at: '12:35',
        type: 'table',
        table: 'T4',
        guests: 4,
        by: 'CPT-1',
        dishes: [
          ['CBR', 2, 'Full'],
          ['CHC', 1, 'Half'],
          ['BNA', 4],
        ],
        pay: 'split',
        customer: 0,
      },
      {
        at: '13:00',
        type: 'parcel',
        by: 'CSH-1',
        dishes: [
          ['CBR', 3, 'Full'],
          ['MSL', 1],
        ],
        billDiscount: {
          type: 'flat',
          value: 5000,
          reason: 'Late parcel',
          by: 'CSH-1',
        },
        pay: 'upi',
      },
      {
        at: '19:50',
        type: 'table',
        table: 'O1',
        guests: 2,
        by: 'CPT-2',
        dishes: [
          ['PBM', 1, 'Half'],
          ['BNA', 3],
          ['MTC', 2],
        ],
        pay: 'cash',
      },
      {
        at: '20:40',
        type: 'delivery',
        by: 'CSH-1',
        dishes: [
          ['VBR', 1],
          ['EBR', 1],
        ],
        pay: 'upi',
        customer: 4,
        delivery: { address: '2nd Main, Domlur, Bengaluru' },
      },
    ],
  },
];

export interface ISampleHistory {
  shifts: TShift[];
  orders: TOrder[];
  lines: TOrderLine[];
  lineChoices: TOrderLineChoice[];
  kots: TKot[];
  kotLines: TKotLine[];
  bills: TBill[];
  discounts: TBillDiscount[];
  payments: TPayment[];
}

/** 2026-12-19 and 08:10 in India become 2026-12-19T02:40:00.000Z. */
const indiaToUtc = (date: string, time: string, plusMinutes = 0): string =>
  new Date(
    Date.parse(`${date}T${time}:00.000+05:30`) + plusMinutes * 60_000,
  ).toISOString();

const PRICE_MODE = 'exclusive';
const ROUND_OFF = 'nearest_rupee';

const buildHistory = (): ISampleHistory => {
  const history: ISampleHistory = {
    shifts: [],
    orders: [],
    lines: [],
    lineChoices: [],
    kots: [],
    kotLines: [],
    bills: [],
    discounts: [],
    payments: [],
  };
  const counters = {
    order: 0,
    line: 0,
    choice: 0,
    kot: 0,
    kotLine: 0,
    bill: 0,
    payment: 0,
    discount: 0,
  };
  const cashier = staffByCode('CSH-1');

  DAYS.forEach((day, dayIndex) => {
    const shiftId = sampleId(ID_KIND.shift, dayIndex + 1);
    let tokenNo = 0;
    let kotNo = 0;
    let cashInPaise = 0;

    for (const spec of day.bills) {
      counters.order += 1;
      const orderId = sampleId(ID_KIND.order, counters.order);
      const createdAt = indiaToUtc(day.date, spec.at);
      const isToken = spec.type === 'token';
      if (isToken) tokenNo += 1;

      const customer =
        spec.customer === undefined ? null : CUSTOMER_BASE[spec.customer]!;

      history.orders.push({
        id: orderId,
        branchId: sampleBranch.id,
        orderType: spec.type,
        status: 'billed',
        tableId: spec.table ? tableByLabel(spec.table).id : null,
        guests: spec.guests ?? null,
        tokenNo: isToken ? tokenNo : null,
        tokenKind: isToken ? 'eat_here' : null,
        customerId: customer?.id ?? null,
        customerName: customer?.name ?? null,
        customerPhone: customer?.phone ?? null,
        deliveryAddress: spec.delivery?.address ?? null,
        pointsAvailable: null,
        pointValuePaise: null,
        gstScheme: 'regular',
        priceMode: PRICE_MODE,
        roundOff: ROUND_OFF,
        shiftId,
        createdById: staffByCode(spec.by).id,
        createdAt,
      });

      // Lines, with prices worked out the way billing does
      const orderLines: TOrderLine[] = [];
      const addLine = (
        variant: TItemVariant,
        quantity: number,
        extraPaise: number,
        label: string,
      ): TOrderLine => {
        counters.line += 1;
        const unitPricePaise =
          resolveVariantPricePaise(variant, samplePriceOverrides, {
            branchId: sampleBranch.id,
            orderType: spec.type,
          }) + extraPaise;
        const line: TOrderLine = {
          id: sampleId(ID_KIND.line, counters.line),
          orderId,
          variantId: variant.id,
          categoryId: sampleMenuItems.find(
            (item) => item.id === variant.itemId,
          )!.categoryId,
          itemName: label,
          unitPricePaise,
          taxRateBp: 500,
          quantity,
          sentQuantity: quantity,
          note: null,
          status: 'active',
          cancelReason: null,
        };
        orderLines.push(line);
        return line;
      };

      for (const [code, quantity, variantName] of spec.dishes) {
        const variant = sampleVariant(code, variantName);
        const item = sampleMenuItems.find(
          (candidate) => candidate.id === variant.itemId,
        )!;
        addLine(
          variant,
          quantity,
          0,
          variantName ? `${item.name}, ${variantName}` : item.name,
        );
      }

      for (const [code, quantity, optionIndexes] of spec.combos ?? []) {
        const options = optionIndexes.map(
          (index) => sampleComboChoiceOptions[index]!,
        );
        const extraPaise = options.reduce(
          (sum, option) => sum + option.extraPricePaise,
          0,
        );
        const item = sampleMenuItems.find(
          (candidate) => candidate.code === code,
        )!;
        const line = addLine(
          sampleVariant(code),
          quantity,
          extraPaise,
          item.name,
        );

        for (const option of options) {
          counters.choice += 1;
          const optionVariant = sampleVariants.find(
            (v) => v.id === option.variantId,
          )!;
          const optionItem = sampleMenuItems.find(
            (m) => m.id === optionVariant.itemId,
          )!;
          history.lineChoices.push({
            id: sampleId(ID_KIND.lineChoice, counters.choice),
            lineId: line.id,
            comboChoiceOptionId: option.id,
            variantId: option.variantId,
            name:
              optionVariant.name === 'Regular'
                ? optionItem.name
                : `${optionItem.name}, ${optionVariant.name}`,
            extraPricePaise: option.extraPricePaise,
          });
        }
      }

      history.lines.push(...orderLines);

      // One KOT per station, all picked up (the day is closed)
      const stations = [
        ...new Set(
          orderLines.map((line) => {
            const variant = sampleVariants.find(
              (v) => v.id === line.variantId,
            )!;
            return sampleMenuItems.find((m) => m.id === variant.itemId)!
              .stationId;
          }),
        ),
      ];

      for (const stationId of stations) {
        counters.kot += 1;
        kotNo += 1;
        const kotId = sampleId(ID_KIND.kot, counters.kot);
        history.kots.push({
          id: kotId,
          orderId,
          stationId,
          kotNo: `K-${kotNo}`,
          type: 'new',
          lane: 'picked_up',
          createdAt: indiaToUtc(day.date, spec.at, 2),
          printedAt: indiaToUtc(day.date, spec.at, 2),
          startedAt: indiaToUtc(day.date, spec.at, 4),
          readyAt: indiaToUtc(day.date, spec.at, 16),
          pickedUpAt: indiaToUtc(day.date, spec.at, 18),
        });

        for (const line of orderLines) {
          const variant = sampleVariants.find((v) => v.id === line.variantId)!;
          if (
            sampleMenuItems.find((m) => m.id === variant.itemId)!.stationId !==
            stationId
          )
            continue;
          counters.kotLine += 1;
          history.kotLines.push({
            id: sampleId(ID_KIND.kotLine, counters.kotLine),
            kotId,
            lineId: line.id,
            quantity: line.quantity,
            isDone: true,
          });
        }
      }

      // The bill, with the shared totals helper
      const totals = calculateBillTotals({
        lines: orderLines.map((line) => ({
          unitPricePaise: line.unitPricePaise,
          quantity: line.quantity,
          rateBasisPoints: line.taxRateBp,
        })),
        ...(spec.billDiscount
          ? {
              billDiscount: {
                type: spec.billDiscount.type,
                value: spec.billDiscount.value,
              },
            }
          : {}),
        priceMode: PRICE_MODE,
        roundOffMode: ROUND_OFF,
      });

      counters.bill += 1;
      const billId = sampleId(ID_KIND.bill, counters.bill);
      const issuedAt = indiaToUtc(day.date, spec.at, 50);

      history.bills.push({
        id: billId,
        orderId,
        branchId: sampleBranch.id,
        billNo: `MN/26-27/${String(counters.bill).padStart(5, '0')}`,
        financialYear: '2026-27',
        billSeq: counters.bill,
        businessDay: day.date,
        invoiceDate: day.date,
        subtotalPaise: totals.subtotalPaise,
        discountPaise: totals.discountPaise,
        pointsPaise: totals.pointsPaise,
        taxableValuePaise: totals.taxableValuePaise,
        cgstPaise: totals.cgstPaise,
        sgstPaise: totals.sgstPaise,
        roundOffPaise: totals.roundOffPaise,
        totalPaise: totals.totalPaise,
        status: spec.cancel ? 'cancelled' : 'paid',
        printCount: 1,
        issuedAt,
        cancelledAt: spec.cancel ? indiaToUtc(day.date, spec.at, 70) : null,
        cancelReason: spec.cancel?.reason ?? null,
        sentOnWhatsAppAt: null,
        paidOnDeviceId: null,
      });

      if (spec.billDiscount) {
        counters.discount += 1;
        const approver = staffByCode(spec.billDiscount.by);
        history.discounts.push({
          id: sampleId(ID_KIND.discount, counters.discount),
          orderId,
          billId,
          lineId: null,
          type: spec.billDiscount.type,
          value: spec.billDiscount.value,
          capPaise: null,
          amountPaise: totals.discountPaise,
          reason: spec.billDiscount.reason,
          givenById: cashier.id,
          approvedById: approver.id === cashier.id ? null : approver.id,
        });
      }

      // Payments add up to exactly the total. A split is cash first, the rest UPI.
      const pay = (
        method: TPaymentMethod,
        amountPaise: number,
        tenderedPaise: number | null,
      ): void => {
        counters.payment += 1;
        history.payments.push({
          id: sampleId(ID_KIND.payment, counters.payment),
          billId,
          method,
          amountPaise,
          tenderedPaise,
          reference:
            method === 'card'
              ? `SLIP${String(counters.payment).padStart(4, '0')}`
              : null,
        });
      };

      const roundUpTo = (paise: number, step: number): number =>
        Math.ceil(paise / step) * step;

      if (spec.pay === 'split') {
        const cashPaise = roundUpTo(Math.floor(totals.totalPaise / 2), 10_000);
        pay('cash', cashPaise, cashPaise);
        pay('upi', totals.totalPaise - cashPaise, null);
        cashInPaise += cashPaise;
      } else if (spec.pay === 'cash') {
        pay('cash', totals.totalPaise, roundUpTo(totals.totalPaise, 50_000));
        cashInPaise += totals.totalPaise;
      } else {
        pay(spec.pay, totals.totalPaise, null);
      }

      // A cancelled cash bill gives the cash back from the drawer
      if (spec.cancel && spec.pay === 'cash') cashInPaise -= totals.totalPaise;
    }

    const expectedCashPaise = day.openingCashPaise + cashInPaise;

    history.shifts.push({
      id: shiftId,
      branchId: sampleBranch.id,
      openedById: cashier.id,
      closedById: staffByCode('MGR-1').id,
      openedAt: indiaToUtc(day.date, '07:30'),
      closedAt: indiaToUtc(day.date, '22:45'),
      openingCashPaise: day.openingCashPaise,
      openingNote: null,
      expectedCashPaise,
      countedCashPaise: expectedCashPaise + day.countedDifferencePaise,
    });
  });

  return history;
};

/** Three closed days (Dec 19 to 21, 2026): shifts, orders, KOTs, bills and payments. */
export const sampleHistory: ISampleHistory = buildHistory();

/** The customers, with their visits counted from the paid bills above. Points are off, so balances are 0. */
export const sampleCustomers: readonly TCustomer[] = CUSTOMER_BASE.map(
  (customer) => {
    const paidVisits = sampleHistory.orders
      .filter((order) => order.customerId === customer.id)
      .filter((order) =>
        sampleHistory.bills.some(
          (bill) => bill.orderId === order.id && bill.status === 'paid',
        ),
      );

    return {
      ...customer,
      visitCount: paidVisits.length,
      lastVisitAt: paidVisits.at(-1)?.createdAt ?? null,
    };
  },
);

/** The settings the sample restaurant uses, by key. */
export const sampleSettings = {
  'tax.setup': { priceMode: PRICE_MODE, roundOff: ROUND_OFF },
  'service.style': {
    style: 'both',
    tokens: {
      firstNumber: 1,
      restartDaily: true,
      screenOn: true,
      payFirst: true,
      askGuests: false,
    },
  },
} as const;
