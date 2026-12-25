import {
  ALWAYS_SERVED,
  newId,
  type ICategory,
  type IImportCheck,
  type IImportResult,
  type IMenuItemDetail,
  type ISignInResponse,
} from '@savora/shared';
import { createRequire } from 'node:module';
import { deflateRawSync } from 'node:zlib';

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

// The library's own zip reader, to change a file by hand
const JSZip = createRequire(createRequire(import.meta.url).resolve('exceljs'))(
  'jszip',
) as {
  loadAsync(data: Buffer): Promise<{
    file(name: string): { async(type: 'string'): Promise<string> } | null;
    file(name: string, content: string): void;
    generateAsync(options: object): Promise<Buffer>;
  }>;
};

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

const apply = (importId: string, as = tokens.boss) =>
  call('POST', `/menu/import/${importId}/apply`, undefined, as);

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
      errorCount: 0,
      newCategories: [],
      errors: [],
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

    expect(result).toMatchObject({ unchangedCount: 2, errors: [] });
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
      errors: [],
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

    expect(result).toMatchObject({ newCount: 2, errors: [] });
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

  it('names each error with its sheet and row, and imports the other rows', async () => {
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
    const codes = result.errors.map((p) => [p.sheet, p.row, p.code]);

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
    expect(result.errors[1]).toMatchObject({
      item: 'New dish',
      message: 'There is no single station called "Bar".',
    });
    expect(result).toMatchObject({ newCount: 1, errorCount: 10 });
    expect(result.ready).toMatchObject([{ item: 'Good one', action: 'new' }]);
    expect(result.warnings).toEqual([]);
    expect(await json<IImportResult>(await apply(result.importId))).toEqual({
      created: 1,
      updated: 0,
      skipped: 10,
    });
    expect((await getDish('VDA')).variants[0]!.pricePaise).toBe(5000);
  });

  it('holds a sheet to the limits of the item editor', async () => {
    const book = await template();

    book
      .getWorksheet('Dishes')!
      .addRow(newRow({ 0: 'LONG', 1: 'x'.repeat(81) }));

    const result = await check(book);

    expect(result.errors).toMatchObject([{ row: 4, code: 'invalid' }]);
    expect(result.errors[0]!.message).toMatch(/^The name: /);
  });

  it('does not mind what is in columns and sheets it does not read', async () => {
    const book = await template();
    const dishes = book.getWorksheet('Dishes')!;

    dishes.getCell('J1').value = 'Last updated';
    rowOf(book, 'IDL').getCell(10).value = new Date('2026-01-02');
    // A stray cell far to the right
    dishes.getCell('XFD1').value = ' ';

    const notes = book.addWorksheet('Sales');

    for (let i = 0; i < 2500; i += 1) notes.addRow([i]);

    expect(await check(book)).toMatchObject({
      unchangedCount: 2,
      errors: [],
    });
  });

  it('flags a dish listed twice without a code', async () => {
    const book = await template();
    const dishes = book.getWorksheet('Dishes')!;

    dishes.addRow(newRow({ 1: 'Masala dosa' }));
    dishes.addRow(newRow({ 1: 'masala dosa' }));

    const result = await check(book);

    expect(result.errors.map((p) => p.code)).toEqual([
      'repeated_name',
      'repeated_name',
    ]);
    expect(result).toMatchObject({ newCount: 0, errorCount: 2 });
  });

  it('copes with a category whose name holds the path sign', async () => {
    await json(
      await call('POST', '/categories', {
        id: newId(),
        parentId: null,
        name: 'A > B',
        colour: null,
        translations: [],
      }),
    );

    const book = await template();

    book.getWorksheet('Dishes')!.addRow(newRow({ 0: 'AB', 2: 'A>B' }));

    const result = await check(book);

    expect(result.newCategories).toEqual(['A', 'A > B']);
    expect((await apply(result.importId)).status).toBe(200);
  });

  it('keeps a dish within the price limit of the item editor', async () => {
    const book = await template();
    const sizes = book.getWorksheet('Sizes')!;
    const prices = book.getWorksheet('Prices')!;

    for (let i = 0; i < 18; i += 1) {
      sizes.addRow(['VDA', `Size ${i}`, 10]);

      for (const branch of ['All branches', 'Main', 'Jayanagar']) {
        for (const type of ['Table', 'Token', 'Parcel', 'Delivery']) {
          prices.addRow(['VDA', `Size ${i}`, branch, type, 11]);
        }
      }
    }

    const result = await check(book);

    expect(result.errors.map((p) => p.code)).toEqual(['too_many_prices']);
  });

  it('keeps old and new translations in the audit row', async () => {
    const book = await template('/menu/export?translations=true');
    const headings = book.getWorksheet('Dishes')!.getRow(1).values as string[];

    rowOf(book, 'IDL').getCell(headings.indexOf('Name (Kannada)')).value =
      'ಹೊಸ';

    const result = await check(book);

    await json(await apply(result.importId));

    const row = await testDb.db.auditLog.findFirstOrThrow({
      where: { entityId: result.importId },
    });

    expect(JSON.stringify(row)).toContain('ಇಡ್ಲಿ');
    expect(JSON.stringify(row)).toContain('ಹೊಸ');
  });

  it('lets a branch manager change only their own branch’s prices', async () => {
    const book = await template('/menu/import/template', tokens.manager);
    const prices = book.getWorksheet('Prices')!;

    prices.addRow(['IDL', 'Regular', 'Jayanagar', 'Table', 41]);
    prices.addRow(['VDA', 'Regular', 'Main', 'Table', 52]);

    const result = await check(book, tokens.manager);

    expect(result.errors.map((p) => p.code)).toEqual(['not_your_branch']);
    expect(result).toMatchObject({ updateCount: 1, errorCount: 1 });
    await json(await apply(result.importId, tokens.manager));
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

    expect(result.errors.map((p) => p.code)).toEqual(['combo_code']);
    await json(await apply(result.importId));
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

    expect(await errorOf(await apply(first.importId, tokens.manager))).toEqual([
      404,
      'import.expired',
    ]);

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

    // 500 rows is the limit for the whole upload: 2 dishes and 1 size are there already
    const full = await template();

    for (let i = 0; i < 497; i += 1) {
      full.getWorksheet('Dishes')!.addRow(newRow({ 0: `L${i}` }));
    }

    expect((await send(await toFile(full))).status).toBe(200);

    full.getWorksheet('Sizes')!.addRow(['L0', 'Half', 10]);
    expect(await errorOf(await send(await toFile(full)))).toEqual([
      400,
      'import.too_many_rows',
    ]);
  });

  it('refuses a zip that unpacks too far, whatever it says about itself', async () => {
    // One part of 70 MB of zeros, in a zip that claims it holds nothing
    const data = deflateRawSync(Buffer.alloc(70 * 1024 * 1024));
    const name = 'xl/sharedStrings.xml';
    const local = Buffer.alloc(30 + name.length);

    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt16LE(name.length, 26);
    local.write(name, 30);

    const entry = Buffer.alloc(46 + name.length);

    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.write(name, 46);

    const end = Buffer.alloc(22);

    end.writeUInt32LE(0x06054b50, 0);
    // No entries, it says
    end.writeUInt32LE(entry.length, 12);
    end.writeUInt32LE(local.length + data.length, 16);

    expect(
      await errorOf(await send(Buffer.concat([local, data, entry, end]))),
    ).toEqual([413, 'import.too_big']);
  });

  it('refuses a file over 1 MB', async () => {
    expect((await send(Buffer.alloc(1024 * 1024 + 1))).status).toBe(413);
  });

  it('needs menu.manage', async () => {
    const file = await toFile(await template());

    expect((await send(file, tokens.viewer)).status).toBe(403);
    expect((await send(file, '')).status).toBe(401);
    expect((await apply(newId(), tokens.viewer)).status).toBe(403);
  });

  /** The template as a file, with one part's XML changed by hand. */
  async function tampered(
    part: string,
    edit: (xml: string) => string,
    isEdit = true,
  ) {
    const zip = await JSZip.loadAsync(await toFile(await template()));

    const xml = await zip.file(part)!.async('string');
    const edited = edit(xml);

    // An edit that found nothing to change would test nothing
    if (isEdit) expect(edited).not.toBe(xml);

    zip.file(part, edited);

    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  }

  const unchanged = async (file: Buffer) =>
    expect(
      await json<IImportCheck>(await call('POST', '/menu/import/check', file)),
    ).toMatchObject({ unchangedCount: 2, newCount: 0, errors: [] });

  it('does not spell out the huge ranges a file may claim', async () => {
    await unchanged(
      await tampered('xl/worksheets/sheet1.xml', (xml) =>
        xml.replace(
          '</sheetData>',
          '</sheetData><mergeCells count="1"><mergeCell ref="A100:XFD1048576"/></mergeCells>' +
            '<dataValidations count="1"><dataValidation type="whole" sqref="A1:XFD1048576">' +
            '<formula1>1</formula1></dataValidation></dataValidations>',
        ),
      ),
    );
    await unchanged(
      await tampered('xl/worksheets/sheet1.xml', (xml) =>
        xml.replace(
          '<sheetData>',
          '<cols><col min="1" max="2000000000" width="9"/></cols><sheetData>',
        ),
      ),
    );
    await unchanged(
      await tampered('xl/workbook.xml', (xml) =>
        xml.replace(
          '</sheets>',
          '</sheets><definedNames><definedName name="x">Dishes!$A$1:$XFD$1048576</definedName></definedNames>',
        ),
      ),
    );
  });

  it('refuses a zip with more parts than a menu file has', async () => {
    const file = await tampered('xl/workbook.xml', (xml) => xml, false);
    const zip = await JSZip.loadAsync(file);

    for (let i = 0; i < 500; i += 1)
      zip.file(`xl/worksheets/sheet${i + 10}.xml`, 'x');

    const many = await zip.generateAsync({ type: 'nodebuffer' });

    expect(
      await errorOf(await call('POST', '/menu/import/check', many)),
    ).toEqual([413, 'import.too_big']);
  });

  it('reads Dishes although another long sheet comes before it', async () => {
    const own = new ExcelJS.Workbook();
    const sales = own.addWorksheet('Sales');

    for (let i = 0; i < 2500; i += 1) sales.addRow(['sold', i]);

    const dishes = own.addWorksheet('Dishes');

    dishes.addRow(['Name', 'Category', 'Price', 'Food type', 'GST %', 'S.No']);
    dishes.addRow(['Upma', 'Tiffin', 40, 'Veg', 5, 1]);
    // Numbered ahead of the dishes to come: nothing import reads
    for (let i = 2; i < 40; i += 1) dishes.addRow(['', '', '', '', '', i]);

    expect(await check(own)).toMatchObject({ newCount: 1, errors: [] });
  });

  it('reads a merged cell as the cell it is merged into', async () => {
    const book = await template();
    const prices = book.getWorksheet('Prices')!;
    const from = prices.rowCount + 1;

    prices.addRow(['IDL', 'Regular', 'Main', 'Table', 44]);
    prices.addRow(['IDL', 'Regular', '', 'Parcel', 46]);
    prices.mergeCells(from, 3, from + 1, 3);

    const result = await check(book);

    expect(result.errors).toEqual([]);
    await json(await apply(result.importId));

    const rows = await testDb.db.priceOverride.findMany({
      where: { deletedAt: null, pricePaise: { in: [4400, 4600] } },
    });

    expect(rows.map((r) => r.branchId)).toEqual([branchId, branchId]);
  });

  it('flags a name listed with a code and again without one', async () => {
    const book = await template();
    const dishes = book.getWorksheet('Dishes')!;

    dishes.addRow(newRow({ 0: 'UP', 1: 'Upma' }));
    dishes.addRow(newRow({ 1: 'upma' }));

    const result = await check(book);

    expect(result.errors.map((p) => p.code)).toEqual(['repeated_name']);
    expect(result).toMatchObject({ newCount: 1, errorCount: 1 });
  });

  it('reads a lone sheet as the dishes, whatever it is called', async () => {
    const own = new ExcelJS.Workbook();
    const sheet = own.addWorksheet('Prices');

    sheet.addRow(['Name', 'Category', 'Price', 'Food type', 'GST %']);
    sheet.addRow(['Upma', 'Tiffin', 40, 'Veg', 5]);

    expect(await check(own)).toMatchObject({ newCount: 1, errors: [] });
  });

  it('takes the last of two columns with one heading', async () => {
    const own = new ExcelJS.Workbook();
    const sheet = own.addWorksheet('Dishes');

    sheet.addRow(['Code', 'Name', 'Category', 'Price', 'Price']);
    sheet.addRow(['IDL', 'Idli', 'Tiffin', 40, 99]);

    expect(await check(own)).toMatchObject({ updateCount: 1 });
  });

  it('does not read text longer than a cell can hold', async () => {
    const own = new ExcelJS.Workbook();
    const sheet = own.addWorksheet('Dishes');

    sheet.addRow(['Name', 'Category', 'Price', 'Food type', 'GST %']);
    sheet.addRow(['x'.repeat(40_000), 'Tiffin', 40, 'Veg', 5]);

    const result = await check(own);

    expect(result.errors.map((p) => p.code)).toContain('unreadable_cell');
  });

  it('puts a row to look at under warnings, and still imports it', async () => {
    const book = await template();
    const dishes = book.getWorksheet('Dishes')!;

    // Idli: more than double the price, no longer veg, and its size renamed
    rowOf(book, 'IDL').getCell(4).value = 'Egg';
    rowOf(book, 'IDL').getCell(7).value = 'Plate';
    rowOf(book, 'IDL').getCell(8).value = 90;
    dishes.addRow(newRow({ 0: 'ST', 1: 'Soup', 2: 'Starterz' }));
    dishes.addRow(newRow({ 0: 'OK', 1: 'Plain' }));

    const result = await check(book);

    expect(result.ready).toMatchObject([{ item: 'Plain', action: 'new' }]);
    expect(result.warnings.map((w) => [w.item, w.code])).toEqual([
      ['Idli', 'food_type_change'],
      ['Idli', 'size_renamed'],
      ['Idli', 'price_change'],
      ['Soup', 'new_category'],
    ]);
    expect(result.warnings[2]!.message).toContain('₹40.00 to ₹90.00');
    expect(result).toMatchObject({ newCount: 2, updateCount: 1, errors: [] });
    expect(await json<IImportResult>(await apply(result.importId))).toEqual({
      created: 2,
      updated: 1,
      skipped: 0,
    });
    expect((await getDish('IDL')).foodType).toBe('egg');
  });

  it('counts rows left out, and warns about a new price far from the old', async () => {
    const book = await template();
    const prices = book.getWorksheet('Prices')!;
    const row = prices.rowCount + 1;

    book.getWorksheet('Sizes')!.addRow(['ILD', 'Half', 20]);
    prices.addRow(['IDL', 'Regular', 'Main', 'Parcel', 450]);

    const result = await check(book);

    expect(result).toMatchObject({ errorCount: 1, updateCount: 1 });
    expect(result.warnings).toMatchObject([
      { sheet: 'Prices', row, code: 'price_change' },
    ]);
    expect(result.warnings[0]!.message).toContain('Parcel, Main, size Regular');
    expect(await json<IImportResult>(await apply(result.importId))).toEqual({
      created: 0,
      updated: 1,
      skipped: 1,
    });

    // A new price is held against what is charged today, not the size's own
    const again = await template();
    const sheet = again.getWorksheet('Prices')!;

    sheet.addRow(['IDL', 'Regular', 'All branches', 'Parcel', 400]);
    sheet.addRow(['IDL', 'Regular', 'Main', 'Table', 400]);

    expect((await check(again)).warnings).toMatchObject([
      { sheet: 'Prices', code: 'price_change' },
      { sheet: 'Prices', code: 'price_change' },
    ]);
  });

  it('splits the template of a long menu into parts that fit one upload', async () => {
    const add = async (from: number) => {
      const own = new ExcelJS.Workbook();
      const sheet = own.addWorksheet('Dishes');

      sheet.addRow(['Code', 'Name', 'Category', 'Price', 'Food type', 'GST %']);

      for (let i = from; i < from + 400; i += 1) {
        sheet.addRow([`P${i}`, `Dish ${i}`, 'Tiffin', 10, 'Veg', 5]);
      }

      await json(await apply((await check(own)).importId));
    };

    await add(0);
    await add(400);

    const counts = [];

    for (const part of [1, 2]) {
      const response = await call('GET', `/menu/import/template?part=${part}`);

      expect(response.headers.get('x-template-parts')).toBe('2');

      const file = Buffer.from(await response.arrayBuffer());
      const result = await json<IImportCheck>(
        await call('POST', '/menu/import/check', file),
      );

      expect(result).toMatchObject({ newCount: 0, updateCount: 0, errors: [] });
      counts.push(result.unchangedCount);
    }

    expect(counts[0]! + counts[1]!).toBe(802);
    expect((await call('GET', '/menu/import/template?part=3')).status).toBe(
      400,
    );
  });
});
