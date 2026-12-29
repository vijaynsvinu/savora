import {
  ALWAYS_SERVED,
  newId,
  type ICategory,
  type IMenuItemDetail,
  type ISignInResponse,
} from '@savora/shared';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createBranch, createStaff } from '../helpers/seed';
import {
  createTestApp,
  startTestServer,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

let testDb: ITestDb;
let server: ITestServer;
let token: string;
let viewerToken: string;
let cookToken: string;

async function call(
  method: string,
  path: string,
  body?: unknown,
  as = token,
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (as) headers.Authorization = `Bearer ${as}`;

  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json<T>(response: Response): Promise<T> {
  expect(response.status, await response.clone().text()).toBeLessThan(300);

  return (await response.json()) as T;
}

async function signIn(username: string): Promise<string> {
  const response = await call(
    'POST',
    '/auth/password',
    { username, password: `${username}-password-1` },
    '',
  );

  return (await json<ISignInResponse>(response)).token;
}

/** The sheets of a downloaded file: each one's rows of cell values, headings first. */
async function download(path: string, as = token) {
  const response = await call('GET', path, undefined, as);

  expect(response.status, await response.clone().text()).toBe(200);

  const book = new ExcelJS.Workbook();

  await book.xlsx.load(await response.arrayBuffer());

  const sheets = new Map<string, unknown[][]>();

  for (const sheet of book.worksheets) {
    const width = sheet.getRow(1).cellCount;
    const rows: unknown[][] = [];

    sheet.eachRow((row) => {
      rows.push(
        Array.from(
          { length: width },
          (_, i) => row.getCell(i + 1).value ?? null,
        ),
      );
    });
    sheets.set(sheet.name, rows);
  }

  return { response, sheets };
}

const DISH_ROW = [
  'Code',
  'Name',
  'Category',
  'Food type',
  'GST %',
  'Station',
  'Size',
  'Price',
  'Description',
];

beforeAll(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));

  const db = testDb.db;
  const branchId = await createBranch(db);
  const { businessId } = await db.branch.findFirstOrThrow({
    where: { id: branchId },
  });
  const otherBranchId = (
    await db.branch.create({
      data: { businessId, name: 'Jayanagar', code: 'JN' },
    })
  ).id;
  const taxRateId = (
    await db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
  ).id;

  await db.taxRate.create({ data: { name: 'GST 18%', rateBp: 1800 } });

  const stationId = (
    await db.station.create({ data: { branchId, name: 'Kitchen' } })
  ).id;

  for (const [username, permissions] of [
    ['boss', ['menu.view', 'menu.manage', 'branch.all']],
    ['viewer', ['menu.view']],
    ['cook', []],
  ] as const) {
    await createStaff(db, {
      branchId,
      permissions: [...permissions],
      account: { username, password: `${username}-password-1` },
    });
  }

  token = await signIn('boss');
  viewerToken = await signIn('viewer');
  cookToken = await signIn('cook');

  const addCategory = async (name: string, parentId: string | null) =>
    (
      await json<ICategory>(
        await call('POST', '/categories', {
          id: newId(),
          parentId,
          name,
          colour: null,
          translations: [],
        }),
      )
    ).id;
  const tiffin = await addCategory('Tiffin', null);
  const dosa = await addCategory('Dosa', tiffin);
  const addDish = async (
    categoryId: string,
    code: string,
    name: string,
    sizes: [string, number][],
    extra: object = {},
  ) =>
    json<IMenuItemDetail>(
      await call('POST', '/menu-items', {
        id: newId(),
        categoryId,
        code,
        name,
        description: null,
        foodType: 'veg',
        taxRateId,
        stationId,
        serving: ALWAYS_SERVED,
        variants: sizes.map(([size, pricePaise], index) => ({
          id: newId(),
          name: size,
          pricePaise,
          isDefault: index === 0,
        })),
        translations: [],
        ...extra,
      }),
    );
  const masala = await addDish(
    dosa,
    'MDS',
    'Masala dosa',
    [
      ['Regular', 7000],
      ['Half', 4550],
    ],
    {
      description: 'With potato',
      translations: [
        { language: 'kn', field: 'name', value: 'ಮಸಾಲೆ ದೋಸೆ' },
        { language: 'hi', field: 'description', value: 'आलू के साथ' },
      ],
    },
  );
  // A code of digits, and a name that a spreadsheet could take for a formula
  const odd = await addDish(tiffin, '007', '=1+1\u0001 Idli', [
    ['Regular', 4000],
  ]);
  const gone = await addDish(tiffin, 'OLD', 'Removed dish', [
    ['Regular', 1000],
  ]);

  expect((await call('DELETE', `/menu-items/${gone.id}`)).status).toBe(204);

  const group = await json<{ id: string }>(
    await call('POST', '/addon-groups', {
      id: newId(),
      name: 'Extras',
      minPick: 0,
      maxPick: 2,
      addons: [{ id: newId(), name: 'Extra chutney', pricePaise: 1000 }],
    }),
  );
  const half = masala.variants.find((v) => v.name === 'Half')!;

  await json(
    await call('PUT', `/menu-items/${masala.id}/pricing`, {
      addonGroupIds: [group.id],
      overrides: [
        {
          variantId: half.id,
          branchId: otherBranchId,
          orderType: null,
          pricePaise: 5000,
        },
        {
          variantId: masala.variants[0]!.id,
          branchId: null,
          orderType: 'parcel',
          pricePaise: 7500,
        },
      ],
      hiddenInBranchIds: [],
    }),
  );
  await json(
    await call('POST', '/combos', {
      id: newId(),
      name: 'Dosa meal',
      code: 'DML',
      categoryId: tiffin,
      pricePaise: 10000,
      taxRateId,
      isOnSale: true,
      serving: ALWAYS_SERVED,
      fixedParts: [{ variantId: masala.variants[0]!.id, quantity: 1 }],
      choiceGroups: [
        {
          id: newId(),
          name: 'Side',
          minPick: 1,
          maxPick: 1,
          options: [
            {
              id: newId(),
              variantId: odd.variants[0]!.id,
              extraPricePaise: 0,
            },
            {
              id: newId(),
              variantId: half.id,
              extraPricePaise: 3000,
            },
          ],
        },
      ],
      translations: [{ language: 'kn', value: 'ದೋಸೆ ಊಟ' }],
    }),
  );
});

afterAll(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('GET /menu/import/template', () => {
  it('holds the current menu, one row a dish and the other sizes apart', async () => {
    const { response, sheets } = await download('/menu/import/template');

    expect(response.headers.get('content-type')).toContain('spreadsheetml');
    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename=menu-template.xlsx',
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect([...sheets.keys()]).toEqual(['Dishes', 'Sizes', 'Prices', 'Help']);
    // Category order, the removed dish and the combo left out, the code still text
    expect(sheets.get('Dishes')).toEqual([
      DISH_ROW,
      ['007', '=1+1 Idli', 'Tiffin', 'Veg', 5, 'Kitchen', 'Regular', 40, null],
      [
        'MDS',
        'Masala dosa',
        'Tiffin > Dosa',
        'Veg',
        5,
        'Kitchen',
        'Regular',
        70,
        'With potato',
      ],
    ]);
    expect(sheets.get('Sizes')).toEqual([
      ['Code', 'Size', 'Price'],
      ['MDS', 'Half', 45.5],
    ]);
    expect(sheets.get('Prices')).toEqual([
      ['Code', 'Size', 'Branch', 'Order type', 'Price'],
      ['MDS', 'Regular', 'All branches', 'Parcel', 75],
      ['MDS', 'Half', 'Jayanagar', 'All order types', 50],
    ]);
  });

  it('lists what can be typed on the Help sheet', async () => {
    const { sheets } = await download('/menu/import/template');
    const column = (index: number) =>
      sheets
        .get('Help')!
        .slice(1)
        .map((row) => row[index])
        .filter((value) => value !== null);

    expect(column(0)).toEqual(['Veg', 'Non-veg', 'Egg']);
    expect(column(1)).toEqual([5, 18]);
    expect(column(2)).toEqual(['Kitchen']);
    expect(column(3)).toEqual(['Tiffin', 'Tiffin > Dosa']);
    expect(column(4)).toEqual(['All branches', 'Jayanagar', 'Main']);
    expect(column(5)).toEqual([
      'All order types',
      'Table',
      'Token',
      'Parcel',
      'Delivery',
    ]);
  });

  it('keeps a name that starts with = as text, not a formula', async () => {
    const response = await call('GET', '/menu/import/template');
    const book = new ExcelJS.Workbook();

    await book.xlsx.load(await response.arrayBuffer());

    const cell = book.getWorksheet('Dishes')!.getCell('B2');

    expect(cell.type).toBe(ExcelJS.ValueType.String);
    expect(cell.formula).toBeUndefined();
  });

  it('is for people who manage the menu', async () => {
    const path = '/menu/import/template';

    expect((await call('GET', path, undefined, viewerToken)).status).toBe(403);
    expect((await call('GET', path, undefined, '')).status).toBe(401);
  });
});

describe('GET /menu/export', () => {
  it('holds dishes, sizes, prices, add-ons and combos', async () => {
    const { response, sheets } = await download('/menu/export', token);

    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename=menu.xlsx',
    );
    expect([...sheets.keys()]).toEqual([
      'Dishes',
      'Sizes',
      'Prices',
      'Add-ons',
      'Combos',
    ]);
    expect(sheets.get('Dishes')![0]).toEqual(DISH_ROW);
    expect(sheets.get('Add-ons')!.slice(1)).toEqual([
      ['Extras', 0, 2, 'Extra chutney', 10, 'MDS'],
    ]);
    expect(sheets.get('Combos')!.slice(1)).toEqual([
      [
        'DML',
        'Dosa meal',
        'Tiffin',
        5,
        100,
        'Yes',
        '1 x Masala dosa (Regular)',
        'Side (pick 1): =1+1 Idli / Masala dosa (Half) +30.00',
        null,
      ],
    ]);
  });

  it('adds the other languages when asked', async () => {
    const { sheets } = await download('/menu/export?translations=true');
    const [headings, , masala] = sheets.get('Dishes')!;
    const cell = (heading: string) => masala![headings!.indexOf(heading)];

    expect(headings).toHaveLength(DISH_ROW.length + 16);
    expect(cell('Name (Kannada)')).toBe('ಮಸಾಲೆ ದೋಸೆ');
    expect(cell('Description (Hindi)')).toBe('आलू के साथ');
    expect(cell('Name (Hindi)')).toBeNull();

    const [comboHeadings, combo] = sheets.get('Combos')!;

    expect(combo![comboHeadings!.indexOf('Name (Kannada)')]).toBe('ದೋಸೆ ಊಟ');
  });

  it('leaves out what is not ticked', async () => {
    const { sheets } = await download(
      '/menu/export?variants=false&prices=false',
    );

    expect([...sheets.keys()]).toEqual(['Dishes', 'Combos']);
    expect(sheets.get('Combos')![0]).not.toContain(
      'Branch and order type prices',
    );
  });

  it('lists no price for a size that no sheet shows', async () => {
    const { sheets } = await download('/menu/export?variants=false');

    expect(sheets.get('Prices')!.slice(1)).toEqual([
      ['MDS', 'Regular', 'All branches', 'Parcel', 75],
    ]);
  });

  it('keeps what is typed into a name or size column as text', async () => {
    const response = await call('GET', '/menu/import/template');
    const book = new ExcelJS.Workbook();

    await book.xlsx.load(await response.arrayBuffer());

    for (const [sheet, heading] of [
      ['Dishes', 'Name'],
      ['Dishes', 'Size'],
      ['Sizes', 'Size'],
      ['Prices', 'Size'],
    ] as const) {
      const page = book.getWorksheet(sheet)!;
      const headings = page.getRow(1).values as string[];

      expect(page.getColumn(headings.indexOf(heading)).numFmt).toBe('@');
    }
  });

  it('refuses a tick that is neither true nor false', async () => {
    const response = await call('GET', '/menu/export?prices=maybe');

    expect(response.status).toBe(400);
  });

  // The file holds every branch's names and prices (security review, 29 Dec 2026)
  it('needs menu.manage', async () => {
    for (const as of [cookToken, viewerToken]) {
      expect((await call('GET', '/menu/export', undefined, as)).status).toBe(
        403,
      );
    }
    expect((await call('GET', '/menu/export', undefined, '')).status).toBe(401);
  });
});
