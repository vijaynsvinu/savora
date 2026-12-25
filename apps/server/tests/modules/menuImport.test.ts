import {
  ALWAYS_SERVED,
  newId,
  type ICategory,
  type IImportCheck,
  type IImportResult,
  type IMenuItemDetail,
  type ISignInResponse,
} from '@savora/shared';
import Database from 'better-sqlite3';
import ExcelJS from 'exceljs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createBranch, createStaff } from '../helpers/seed';
import {
  createTestApp,
  readErrorBody,
  startTestServer,
  type ITestServer,
} from '../helpers/testApp';
import { createTestDb, type ITestDb } from '../helpers/testDb';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

let testDb: ITestDb;
let server: ITestServer;
let branchId: string;
let otherBranchId: string;
let taxRateId: string;
let stationId: string;
let tokens: { boss: string; manager: string; viewer: string };
let tiffinId: string;
let idli: IMenuItemDetail;

async function call(
  method: string,
  path: string,
  body?: unknown,
  as = tokens.boss,
): Promise<Response> {
  const isFile = Buffer.isBuffer(body);
  const headers: Record<string, string> = {
    'Content-Type': isFile ? XLSX : 'application/json',
  };

  if (as) headers.Authorization = `Bearer ${as}`;

  return fetch(`${server.baseUrl}/api/v1${path}`, {
    method,
    headers,
    body:
      body === undefined
        ? undefined
        : isFile
          ? new Uint8Array(body)
          : JSON.stringify(body),
  });
}

async function json<T>(response: Response): Promise<T> {
  expect(response.status, await response.clone().text()).toBeLessThan(300);

  return (await response.json()) as T;
}

async function errorOf(response: Response) {
  return [response.status, (await readErrorBody(response)).error.code];
}

async function template(path = '/menu/import/template', as = tokens.boss) {
  const response = await call('GET', path, undefined, as);
  const book = new ExcelJS.Workbook();

  await book.xlsx.load(await response.arrayBuffer());

  return book;
}

const toFile = async (book: ExcelJS.Workbook) =>
  Buffer.from(await book.xlsx.writeBuffer());

const check = async (book: ExcelJS.Workbook, as = tokens.boss) =>
  json<IImportCheck>(
    await call('POST', '/menu/import/check', await toFile(book), as),
  );

const apply = (importId: string, skipProblems = false, as = tokens.boss) =>
  call('POST', `/menu/import/${importId}/apply`, { skipProblems }, as);

/** The row of a dish on the Dishes sheet, by its code. */
function rowOf(book: ExcelJS.Workbook, code: string): ExcelJS.Row {
  let found: ExcelJS.Row | undefined;

  book.getWorksheet('Dishes')!.eachRow((row) => {
    if (row.getCell(1).value === code) found = row;
  });

  return found!;
}

// Code, Name, Category, Food type, GST %, Station, Size, Price, Description
const newRow = (cells: Partial<Record<number, string | number | Date>>) => {
  const row = ['', 'New dish', 'Tiffin', 'Veg', 5, 'Kitchen', '', 50, ''] as (
    string | number | Date
  )[];

  for (const [column, value] of Object.entries(cells)) {
    row[Number(column)] = value!;
  }

  return row;
};

const getDish = async (code: string) => {
  const rows = await json<{ id: string; code: string }[]>(
    await call('GET', '/menu-items'),
  );

  return json<IMenuItemDetail>(
    await call('GET', `/menu-items/${rows.find((r) => r.code === code)!.id}`),
  );
};

const countMenuEvents = () =>
  testDb.db.event.count({ where: { branchId, type: 'menu.changed' } });

// Each test gets a database of its own with the same two dishes
beforeEach(async () => {
  testDb = await createTestDb();
  server = await startTestServer(createTestApp(testDb.db));

  const db = testDb.db;

  branchId = await createBranch(db);

  const { businessId } = await db.branch.findFirstOrThrow({
    where: { id: branchId },
  });

  otherBranchId = (
    await db.branch.create({
      data: { businessId, name: 'Jayanagar', code: 'JN' },
    })
  ).id;
  taxRateId = (
    await db.taxRate.create({ data: { name: 'GST 5%', rateBp: 500 } })
  ).id;
  await db.taxRate.create({ data: { name: 'GST 18%', rateBp: 1800 } });
  stationId = (await db.station.create({ data: { branchId, name: 'Kitchen' } }))
    .id;

  const signedIn: string[] = [];

  for (const [username, permissions] of [
    ['boss', ['menu.view', 'menu.manage', 'branch.all']],
    ['manager', ['menu.view', 'menu.manage']],
    ['viewer', ['menu.view']],
  ] as const) {
    await createStaff(db, {
      branchId,
      permissions: [...permissions],
      account: { username, password: `${username}-password-1` },
    });

    const response = await call(
      'POST',
      '/auth/password',
      { username, password: `${username}-password-1` },
      '',
    );

    signedIn.push((await json<ISignInResponse>(response)).token);
  }

  tokens = {
    boss: signedIn[0]!,
    manager: signedIn[1]!,
    viewer: signedIn[2]!,
  };
  tiffinId = (
    await json<ICategory>(
      await call('POST', '/categories', {
        id: newId(),
        parentId: null,
        name: 'Tiffin',
        colour: null,
        translations: [],
      }),
    )
  ).id;

  const add = async (code: string, name: string, sizes: [string, number][]) =>
    json<IMenuItemDetail>(
      await call('POST', '/menu-items', {
        id: newId(),
        categoryId: tiffinId,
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
        translations: [{ language: 'kn', field: 'name', value: 'ಇಡ್ಲಿ' }],
      }),
    );

  idli = await add('IDL', 'Idli', [
    ['Regular', 4000],
    ['Half', 2550],
  ]);
  await add('VDA', 'Vada', [['Regular', 5000]]);
});

afterEach(async () => {
  await server.close();
  await testDb.cleanup();
});

describe('a sheet that was not touched', () => {
  it('changes nothing', async () => {
    const events = await countMenuEvents();
    const result = await check(await template());

    expect(result).toMatchObject({
      newCount: 0,
      updateCount: 0,
      unchangedCount: 2,
      skippedCount: 0,
      newCategories: [],
      problems: [],
    });
    expect(await json<IImportResult>(await apply(result.importId))).toEqual({
      created: 0,
      updated: 0,
      skipped: 0,
    });
    expect(await countMenuEvents()).toBe(events);
  });

  it('changes nothing as an export with the other languages', async () => {
    const result = await check(
      await template('/menu/export?translations=true'),
    );

    expect(result).toMatchObject({ unchangedCount: 2, problems: [] });
  });
});

describe('importing a filled sheet', () => {
  it('creates and updates dishes, sizes, prices and categories in one go', async () => {
    const book = await template();
    const events = await countMenuEvents();

    rowOf(book, 'IDL').getCell(8).value = 45;
    book.getWorksheet('Sizes')!.addRow(['IDL', 'Large', 60]);
    book
      .getWorksheet('Prices')!
      .addRow(['IDL', 'Half', 'Jayanagar', 'Parcel', '₹30.50']);
    book
      .getWorksheet('Dishes')!
      .addRow(
        newRow({ 0: 'mds', 1: 'Masala dosa', 2: 'Tiffin > Dosa', 7: 70 }),
      );
    // No code, so one is made from the name
    book
      .getWorksheet('Dishes')!
      .addRow(newRow({ 1: 'Filter Coffee', 2: 'Drinks > Hot', 4: '18%' }));

    const result = await check(book);

    expect(result).toMatchObject({
      newCount: 2,
      updateCount: 1,
      unchangedCount: 1,
      newCategories: ['Tiffin > Dosa', 'Drinks', 'Drinks > Hot'],
      problems: [],
    });
    expect(await json<IImportResult>(await apply(result.importId))).toEqual({
      created: 2,
      updated: 1,
      skipped: 0,
    });

    const changed = await getDish('IDL');
    const size = (name: string) =>
      changed.variants.find((v) => v.name === name)!;

    expect(changed.variants.map((v) => [v.name, v.pricePaise])).toEqual([
      ['Regular', 4500],
      ['Half', 2550],
      ['Large', 6000],
    ]);
    // The size that was there keeps its id, and the dish its translation
    expect(size('Half').id).toBe(
      idli.variants.find((v) => v.name === 'Half')!.id,
    );
    expect(changed.translations).toHaveLength(1);
    expect(changed.overrides).toEqual([
      {
        variantId: size('Half').id,
        branchId: otherBranchId,
        orderType: 'parcel',
        pricePaise: 3050,
      },
    ]);
    expect((await getDish('MDS')).variants[0]).toMatchObject({
      name: 'Regular',
      pricePaise: 7000,
      isDefault: true,
    });
    expect((await getDish('FC')).name).toBe('Filter Coffee');
    expect(await countMenuEvents()).toBe(events + 1);
    expect(
      await testDb.db.auditLog.count({ where: { entityId: result.importId } }),
    ).toBe(1);
  });

  it('takes a person’s own list with only the needed columns', async () => {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('Sheet1');

    sheet.addRow(['Name', 'Category', 'Price', 'Food type', 'GST %']);
    sheet.addRow(['Poori', 'Tiffin', 55, 'veg', 0.05]);
    // A cell shown as a percent holds 0.05
    sheet.getCell('E2').numFmt = '0%';
    sheet.addRow([
      'Upma',
      'Tiffin',
      { formula: '40+2', result: 41.99999999999999 },
      'Veg',
      5,
    ]);

    const result = await check(book);

    expect(result).toMatchObject({ newCount: 2, problems: [] });
    await json(await apply(result.importId));
    expect((await getDish('UPM')).variants[0]!.pricePaise).toBe(4200);
  });

  it('adds a translation and keeps what is left empty', async () => {
    const book = await template('/menu/export?translations=true');
    const sheet = book.getWorksheet('Dishes')!;
    const headings = sheet.getRow(1).values as string[];
    const row = rowOf(book, 'IDL');

    row.getCell(headings.indexOf('Name (Hindi)')).value = 'इडली';
    row.getCell(headings.indexOf('Name (Kannada)')).value = '';

    const result = await check(book);

    expect(result.updateCount).toBe(1);
    await json(await apply(result.importId));
    expect((await getDish('IDL')).translations).toHaveLength(2);
  });

  it('names each problem with its sheet and row, and imports the rest if asked', async () => {
    const book = await template();
    const dishes = book.getWorksheet('Dishes')!;

    rowOf(book, 'VDA').getCell(8).value = null;
    dishes.addRow(newRow({ 0: 'A1', 5: 'Bar' }));
    dishes.addRow(newRow({ 0: 'A2', 4: 12 }));
    dishes.addRow(newRow({ 0: 'A3', 3: '' }));
    dishes.addRow(newRow({ 0: 'A4' }));
    dishes.addRow(newRow({ 0: 'A4', 1: 'Twice' }));
    dishes.addRow(newRow({ 0: 'A5', 7: 'fifty' }));
    dishes.addRow(newRow({ 0: 'A6', 4: new Date('2026-01-02') }));
    dishes.addRow(newRow({ 0: '', 1: 'Idli' }));
    dishes.addRow(newRow({ 0: 'GOOD', 1: 'Good one' }));
    book.getWorksheet('Sizes')!.addRow(['ZZZ', 'Half', 10]);

    const result = await check(book);
    const codes = result.problems.map((p) => [p.sheet, p.row, p.code]);

    expect(codes).toEqual([
      ['Dishes', 3, 'missing_price'],
      ['Dishes', 4, 'unknown_station'],
      ['Dishes', 5, 'bad_gst'],
      ['Dishes', 6, 'missing_food_type'],
      ['Dishes', 7, 'repeated_code'],
      ['Dishes', 8, 'repeated_code'],
      ['Dishes', 9, 'bad_price'],
      ['Dishes', 10, 'unreadable_cell'],
      ['Dishes', 10, 'missing_gst'],
      ['Dishes', 11, 'code_needed'],
      ['Sizes', 3, 'unknown_code'],
    ]);
    expect(result.problems[1]).toMatchObject({
      item: 'New dish',
      message: 'There is no single station called "Bar".',
    });
    expect(result).toMatchObject({ newCount: 1, skippedCount: 9 });
    expect(await errorOf(await apply(result.importId))).toEqual([
      409,
      'import.has_problems',
    ]);
    expect(
      await json<IImportResult>(await apply(result.importId, true)),
    ).toEqual({ created: 1, updated: 0, skipped: 9 });
    expect((await getDish('VDA')).variants[0]!.pricePaise).toBe(5000);
  });

  it('holds a sheet to the limits of the item editor', async () => {
    const book = await template();

    book
      .getWorksheet('Dishes')!
      .addRow(newRow({ 0: 'LONG', 1: 'x'.repeat(81) }));

    const result = await check(book);

    expect(result.problems).toMatchObject([{ row: 4, code: 'invalid' }]);
    expect(result.problems[0]!.message).toMatch(/^The name: /);
  });

  it('lets a branch manager change only their own branch’s prices', async () => {
    const book = await template('/menu/import/template', tokens.manager);
    const prices = book.getWorksheet('Prices')!;

    prices.addRow(['IDL', 'Regular', 'Jayanagar', 'Table', 41]);
    prices.addRow(['VDA', 'Regular', 'Main', 'Table', 52]);

    const result = await check(book, tokens.manager);

    expect(result.problems.map((p) => p.code)).toEqual(['not_your_branch']);
    expect(result).toMatchObject({ updateCount: 1, skippedCount: 1 });
    await json(await apply(result.importId, true, tokens.manager));
    expect((await getDish('IDL')).overrides).toEqual([]);
    expect((await getDish('VDA')).overrides).toHaveLength(1);
  });

  it('refuses a combo’s code, and keeps a combo’s food mark right', async () => {
    const combo = await json<{ id: string }>(
      await call('POST', '/combos', {
        id: newId(),
        name: 'Meal',
        code: 'MEL',
        categoryId: tiffinId,
        pricePaise: 8000,
        taxRateId,
        isOnSale: true,
        serving: ALWAYS_SERVED,
        fixedParts: [{ variantId: idli.variants[0]!.id, quantity: 1 }],
        choiceGroups: [],
        translations: [],
      }),
    );
    const book = await template();

    rowOf(book, 'IDL').getCell(4).value = 'Egg';
    book.getWorksheet('Dishes')!.addRow(newRow({ 0: 'MEL' }));

    const result = await check(book);

    expect(result.problems.map((p) => p.code)).toEqual(['combo_code']);
    await json(await apply(result.importId, true));
    expect(
      (
        await json<{ foodType: string }>(
          await call('GET', `/combos/${combo.id}`),
        )
      ).foodType,
    ).toBe('egg');
  });
});

describe('the apply step', () => {
  async function checkedPriceChange() {
    const book = await template();

    rowOf(book, 'IDL').getCell(8).value = 44;

    return check(book);
  }

  it('is refused when the menu changed since the check', async () => {
    const result = await checkedPriceChange();

    await call('DELETE', `/menu-items/${(await getDish('VDA')).id}`);

    expect(await errorOf(await apply(result.importId))).toEqual([
      409,
      'import.stale',
    ]);
    expect((await getDish('IDL')).variants[0]!.pricePaise).toBe(4000);
  });

  it('gives the same answer when asked twice, and writes once', async () => {
    const result = await checkedPriceChange();
    const events = await countMenuEvents();
    const answers = await Promise.all([
      apply(result.importId).then((r) => json<IImportResult>(r)),
      apply(result.importId).then((r) => json<IImportResult>(r)),
    ]);

    expect(answers[0]).toEqual({ created: 0, updated: 1, skipped: 0 });
    expect(answers[1]).toEqual(answers[0]);
    expect(await json(await apply(result.importId))).toEqual(answers[0]);
    expect(await countMenuEvents()).toBe(events + 1);
  });

  it('saves nothing when one write fails, and can be tried again', async () => {
    const book = await template();

    rowOf(book, 'IDL').getCell(8).value = 44;
    book.getWorksheet('Sizes')!.addRow(['VDA', 'Boom', 10]);
    book.getWorksheet('Dishes')!.addRow(newRow({ 0: 'NEW', 2: 'Sweets' }));

    const result = await check(book);
    const sqlite = new Database(testDb.url.replace('file:', ''));

    sqlite.exec(
      `CREATE TRIGGER boom BEFORE INSERT ON ItemVariant WHEN NEW.name = 'Boom'
       BEGIN SELECT RAISE(ABORT, 'boom'); END`,
    );

    expect((await apply(result.importId)).status).toBe(500);
    expect((await getDish('IDL')).variants[0]!.pricePaise).toBe(4000);
    expect(await testDb.db.category.count({ where: { name: 'Sweets' } })).toBe(
      0,
    );
    sqlite.exec('DROP TRIGGER boom');
    sqlite.close();
    expect(await json(await apply(result.importId))).toEqual({
      created: 1,
      updated: 2,
      skipped: 0,
    });
  });

  it('belongs to the person who checked, and to their last sheet only', async () => {
    const first = await checkedPriceChange();

    expect(
      await errorOf(await apply(first.importId, false, tokens.manager)),
    ).toEqual([404, 'import.expired']);

    await checkedPriceChange();

    expect(await errorOf(await apply(first.importId))).toEqual([
      404,
      'import.expired',
    ]);
  });
});

describe('what is refused at the door', () => {
  const send = (file: Buffer, as = tokens.boss) =>
    call('POST', '/menu/import/check', file, as);

  it('refuses a file that is not Excel, a missing column and too many rows', async () => {
    expect(
      await errorOf(await send(Buffer.from('Name,Price\nIdli,40'))),
    ).toEqual([400, 'import.not_excel']);

    const book = new ExcelJS.Workbook();

    book.addWorksheet('Dishes').addRow(['Name', 'Price']);
    expect(await errorOf(await send(await toFile(book)))).toEqual([
      400,
      'import.missing_columns',
    ]);

    const long = await template();

    for (let i = 0; i < 1999; i += 1) {
      long.getWorksheet('Dishes')!.addRow(newRow({ 0: `L${i}` }));
    }

    expect(await errorOf(await send(await toFile(long)))).toEqual([
      400,
      'import.too_many_rows',
    ]);
  });

  it('refuses a file over 5 MB', async () => {
    expect((await send(Buffer.alloc(5 * 1024 * 1024 + 1))).status).toBe(413);
  });

  it('needs menu.manage', async () => {
    const file = await toFile(await template());

    expect((await send(file, tokens.viewer)).status).toBe(403);
    expect((await send(file, '')).status).toBe(401);
    expect((await apply(newId(), false, tokens.viewer)).status).toBe(403);
  });
});
