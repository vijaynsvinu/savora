import { inflateRawSync } from 'node:zlib';

import ExcelJS from 'exceljs';

import { AppError } from './AppError';

// The one place that talks to the Excel library (decision D8). Never use its streaming reader or
// writer (`ExcelJS.stream`): the reader unpacks files with a package that has a known path flaw.

export const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface ISheetColumn {
  heading: string;
  width: number;
  /** `text` keeps what is typed as it is (a code like 007); `money` shows two decimals. */
  kind?: 'text' | 'money';
}

export interface ISheet {
  name: string;
  columns: ISheetColumn[];
  rows: (string | number | null)[][];
}

const NUMBER_FORMATS = { text: '@', money: '0.00' } as const;

/** Makes an .xlsx file. The first row of each sheet holds the headings and stays in view. */
export async function writeWorkbook(sheets: ISheet[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();

  for (const sheet of sheets) {
    const page = workbook.addWorksheet(sheet.name, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    page.columns = sheet.columns.map(({ heading, width, kind }) => ({
      header: heading,
      width,
      style: kind ? { numFmt: NUMBER_FORMATS[kind] } : {},
    }));
    // A string stays text in the file, so a name that starts with = is never run as a formula
    page.addRows(sheet.rows);
    page.getRow(1).font = { bold: true };
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export interface IReadCell {
  value: string | number | null;
  /** The cell is shown as a percent, so 5% is held as 0.05. */
  isPercent: boolean;
  /** A date or an Excel error: not something a menu sheet can hold. */
  isUnreadable: boolean;
}

export interface IReadSheet {
  name: string;
  /** The first row's words, in column order. */
  headings: string[];
  /** The rows under them that hold something, with their row numbers in Excel. */
  rows: { row: number; cells: IReadCell[] }[];
}

// An .xlsx file is a zip. A small one can unpack into gigabytes, two readers can see different
// parts in the same file, and the library spells out every cell of any range it meets. So the
// uploaded file never reaches the library: the few parts import needs are unpacked here, with caps,
// and packed again into a clean zip.
const MAX_UNPACKED_BYTES = 10 * 1024 * 1024;
/** The parts import reads. A real menu file has a few dozen. */
const MAX_PARTS = 500;
const WANTED_PARTS =
  /^(_rels\/\.rels|xl\/(workbook|sharedStrings|styles)\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/worksheets\/sheet\d+\.xml)$/;
/** Everything a sheet's XML may hold besides its cells: merges, validations, column spans... */
const IGNORED_SHEET_NODES = [
  'autoFilter',
  'cols',
  'conditionalFormatting',
  'dataValidations',
  'dimension',
  'drawing',
  'extLst',
  'headerFooter',
  'hyperlinks',
  'pageMargins',
  'pageSetup',
  'picture',
  'printOptions',
  'rowBreaks',
  'sheetFormatPr',
  'sheetPr',
  'sheetProtection',
  'sheetViews',
  'tableParts',
];
const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const PART_HEADER = 0x04034b50;
const ZIP64 = 0xffffffff;

function notExcel(): AppError {
  return new AppError(
    400,
    'import.not_excel',
    'This is not an Excel file (.xlsx).',
  );
}

function tooBig(): AppError {
  return new AppError(413, 'import.too_big', 'This file holds too much.');
}

/** One part unpacked, refusing to go past `room`. */
function unpack(data: Buffer, method: number, room: number): Buffer {
  // Stored as it is
  if (method === 0) return data;
  if (method !== 8) throw notExcel();

  try {
    return inflateRawSync(data, { maxOutputLength: Math.max(room, 1) });
  } catch (error) {
    if (error instanceof RangeError) throw tooBig();

    throw notExcel();
  }
}

/** The parts import needs, unpacked, by name. */
function readParts(file: Buffer): Map<string, Buffer> {
  let end = file.length - 22;

  while (end >= 0 && file.readUInt32LE(end) !== END_OF_DIRECTORY) end -= 1;

  if (end < 0) throw notExcel();

  let at = file.readUInt32LE(end + 16);

  if (at === ZIP64) throw notExcel();

  const parts = new Map<string, Buffer>();
  let count = 0;
  let packedTotal = 0;
  let total = 0;

  // Every entry there is, whatever count the file claims
  while (at + 46 <= end && file.readUInt32LE(at) === DIRECTORY_ENTRY) {
    const method = file.readUInt16LE(at + 10);
    const packed = file.readUInt32LE(at + 20);
    const nameLength = file.readUInt16LE(at + 28);
    const local = file.readUInt32LE(at + 42);
    const name = file
      .toString('utf8', at + 46, at + 46 + nameLength)
      .replace(/^\//, '');

    packedTotal += packed;

    // Entries that share the same bytes would have them unpacked over and over
    if (packedTotal > file.length || local + 30 > file.length) throw notExcel();

    if (WANTED_PARTS.test(name)) {
      count += 1;

      if (count > MAX_PARTS) throw tooBig();

      const start =
        local +
        30 +
        file.readUInt16LE(local + 26) +
        file.readUInt16LE(local + 28);
      const data = unpack(
        file.subarray(start, start + packed),
        method,
        MAX_UNPACKED_BYTES - total,
      );

      total += data.length;

      if (total > MAX_UNPACKED_BYTES) throw tooBig();

      parts.set(name, data);
    }

    at +=
      46 + nameLength + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
  }

  return parts;
}

/** A zip of the parts, stored unpacked. The library does not look at the checksums. */
function packParts(parts: Map<string, Buffer>): Buffer {
  const bodies: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;

  for (const [name, data] of parts) {
    const title = Buffer.from(name);
    const header = Buffer.alloc(30);
    const entry = Buffer.alloc(46);

    header.writeUInt32LE(PART_HEADER, 0);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(title.length, 26);

    entry.writeUInt32LE(DIRECTORY_ENTRY, 0);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(title.length, 28);
    entry.writeUInt32LE(offset, 42);

    bodies.push(header, title, data);
    directory.push(entry, title);
    offset += header.length + title.length + data.length;
  }

  const end = Buffer.alloc(22);
  const size = directory.reduce((sum, part) => sum + part.length, 0);

  end.writeUInt32LE(END_OF_DIRECTORY, 0);
  end.writeUInt16LE(parts.size, 8);
  end.writeUInt16LE(parts.size, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...bodies, ...directory, end]);
}

/** The file as the library may safely read it. */
function toCleanWorkbook(file: Buffer): Buffer {
  const parts = readParts(file);
  const workbook = parts.get('xl/workbook.xml');

  if (!workbook) throw notExcel();

  // A named range is spelled out cell by cell too. Renamed, the library passes over it
  parts.set(
    'xl/workbook.xml',
    Buffer.from(
      workbook.toString('utf8').replaceAll('definedName', 'ignoredName'),
    ),
  );

  return packParts(parts);
}

/** The most a real Excel cell holds. */
const MAX_TEXT = 32_767;
const MAX_MERGES = 20_000;

type TMergedSheet = ExcelJS.Worksheet & { mergedRefs?: string[] };

// The library writes a merged range out cell by cell as it loads, however large the range claims
// to be. It keeps the list instead, and the ranges are applied below to the cells that are read.
const sheetPrototype = Object.getPrototypeOf(
  new ExcelJS.Workbook().addWorksheet('any'),
) as {
  _parseMergeCells(this: TMergedSheet, model: { mergeCells?: string[] }): void;
};

sheetPrototype._parseMergeCells = function keep(model) {
  this.mergedRefs = model.mergeCells;
};

/** The rows of one column that are merged, and the cell they take their words from. */
interface IMerge {
  top: number;
  bottom: number;
  left: number;
}

const RANGE = /^([A-Z]{1,3})(\d+):([A-Z]{1,3})(\d+)$/;

const columnNumber = (letters: string) =>
  [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);

/** The merged ranges over each column that is read, from the top down. */
function findMerges(refs: string[], columns: number[]): Map<number, IMerge[]> {
  if (refs.length > MAX_MERGES) throw tooBig();

  const merges = new Map<number, IMerge[]>(columns.map((c) => [c, []]));

  for (const ref of refs) {
    const found = RANGE.exec(ref);

    if (!found) continue;

    const left = columnNumber(found[1]!);
    const right = columnNumber(found[3]!);

    for (const column of columns) {
      if (column < left || column > right) continue;

      merges
        .get(column)!
        .push({ top: Number(found[2]), bottom: Number(found[4]), left });
    }
  }

  for (const list of merges.values()) list.sort((a, b) => a.top - b.top);

  return merges;
}

/** Styled text as its words. Many cells may share one, so it is put together only once. */
const joined = new WeakMap<object, string>();

function toWords(richText: ExcelJS.RichText[]): string {
  let words = joined.get(richText);

  if (words === undefined) {
    words = richText.map((part) => part.text).join('');
    joined.set(richText, words);
  }

  return words;
}

function toReadCell(cell: ExcelJS.Cell): IReadCell {
  let value = cell.value as unknown;

  // A formula counts as what it worked out to, styled text as its words
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    if ('richText' in value) {
      value = toWords((value as ExcelJS.CellRichTextValue).richText);
    } else if ('formula' in value || 'sharedFormula' in value) {
      value = (value as { result?: unknown }).result ?? null;
    }
  }

  // Longer than Excel allows: not copied around, one cell at a time, by what follows
  const isTooLong = typeof value === 'string' && value.length > MAX_TEXT;

  if (isTooLong) value = undefined;
  if (typeof value === 'string') value = value.trim() || null;
  if (typeof value === 'boolean') value = String(value);

  const isPlain =
    value === null || typeof value === 'string' || typeof value === 'number';

  return {
    value: isPlain ? (value as string | number | null) : null,
    isPercent: (cell.numFmt ?? '').includes('%'),
    isUnreadable: isTooLong || (!isPlain && value !== undefined),
  };
}

export interface IWantedSheet {
  /** How many filled rows the sheet may have. */
  maxRows: number;
  /** The columns to read, by the words in the first row. Others are passed over. */
  headings: string[];
}

/** Reads the sheets of an .xlsx file that are wanted, and in them the columns that are wanted. */
export async function readWorkbook(
  file: Buffer,
  want: (sheetName: string, allNames: string[]) => IWantedSheet | null,
): Promise<IReadSheet[]> {
  const clean = toCleanWorkbook(file);
  const workbook = new ExcelJS.Workbook();

  // The library's own errors say nothing a person could use
  try {
    await workbook.xlsx.load(clean as unknown as ArrayBuffer, {
      ignoreNodes: IGNORED_SHEET_NODES,
    });
  } catch {
    throw notExcel();
  }

  const names = workbook.worksheets.map((sheet) => sheet.name);

  return workbook.worksheets.flatMap((sheet) => {
    const wanted = want(sheet.name, names);

    if (!wanted) return [];

    const asked = new Set(wanted.headings.map((h) => h.toLowerCase()));
    const found = new Map<string, { column: number; heading: string }>();

    // One column for each heading, the last one of that name
    sheet.getRow(1).eachCell((cell, column) => {
      const heading = String(toReadCell(cell).value ?? '');
      const key = heading.toLowerCase();

      if (asked.has(key)) found.set(key, { column, heading });
    });

    const columns = [...found.values()].map((c) => c.column);
    const headings = [...found.values()].map((c) => c.heading);
    const merges = findMerges(
      (sheet as TMergedSheet).mergedRefs ?? [],
      columns,
    );
    const passed = new Map<number, number>();

    /** The cell that holds what shows at this place. */
    const cellAt = (row: ExcelJS.Row, number: number, column: number) => {
      const list = merges.get(column)!;
      let next = passed.get(column) ?? 0;

      while (next < list.length && list[next]!.bottom < number) next += 1;

      passed.set(column, next);

      const merge = list[next];

      return merge && merge.top <= number
        ? sheet.getRow(merge.top).getCell(merge.left)
        : row.getCell(column);
    };

    const rows: IReadSheet['rows'] = [];

    sheet.eachRow((row, number) => {
      if (number === 1) return;

      const cells = columns.map((column) =>
        toReadCell(cellAt(row, number, column)),
      );

      if (cells.every((c) => c.value === null && !c.isUnreadable)) return;

      if (rows.length >= wanted.maxRows) {
        throw new AppError(
          400,
          'import.too_many_rows',
          `The ${sheet.name} sheet has too many rows.`,
          { sheet: sheet.name, max: wanted.maxRows },
        );
      }

      rows.push({ row: number, cells });
    });

    return [{ name: sheet.name, headings, rows }];
  });
}
