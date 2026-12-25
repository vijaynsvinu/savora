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

// An .xlsx file is a zip, and a small one can unpack into gigabytes. The sizes and counts a zip
// declares can be forged, so every part is unpacked here, with a cap, before the library sees it.
const MAX_UNPACKED_BYTES = 60 * 1024 * 1024;
const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const ZIP64 = 0xffffffff;
/** Sheets are never this wide. A stray cell far to the right would otherwise cost millions. */
const MAX_COLUMNS = 100;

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

/** How big one part unpacks to, refusing to go past `room`. */
function unpackedSize(data: Buffer, method: number, room: number): number {
  // Stored as it is
  if (method === 0) return data.length;
  if (method !== 8) throw notExcel();

  try {
    return inflateRawSync(data, { maxOutputLength: Math.max(room, 1) }).length;
  } catch (error) {
    if (error instanceof RangeError) throw tooBig();

    throw notExcel();
  }
}

/** Checks the zip the way the library will read it: from the last end record to its directory. */
function assertSensibleZip(file: Buffer): void {
  let end = file.length - 4;

  while (end >= 0 && file.readUInt32LE(end) !== END_OF_DIRECTORY) end -= 1;

  if (end < 0 || end + 22 > file.length) throw notExcel();

  const size = file.readUInt32LE(end + 12);
  let at = file.readUInt32LE(end + 16);

  // A directory that is not right before its end record is read differently by different readers
  if (size === ZIP64 || at === ZIP64 || at + size !== end) throw notExcel();

  let total = 0;

  // Every entry there is, whatever count the file claims
  while (at < end) {
    if (at + 46 > end || file.readUInt32LE(at) !== DIRECTORY_ENTRY) {
      throw notExcel();
    }

    const method = file.readUInt16LE(at + 10);
    const packed = file.readUInt32LE(at + 20);
    const local = file.readUInt32LE(at + 42);

    if (local + 30 > file.length) throw notExcel();

    const start =
      local +
      30 +
      file.readUInt16LE(local + 26) +
      file.readUInt16LE(local + 28);

    total += unpackedSize(
      file.subarray(start, start + packed),
      method,
      MAX_UNPACKED_BYTES - total,
    );

    if (total > MAX_UNPACKED_BYTES) throw tooBig();

    at +=
      46 +
      file.readUInt16LE(at + 28) +
      file.readUInt16LE(at + 30) +
      file.readUInt16LE(at + 32);
  }
}

function toReadCell(cell: ExcelJS.Cell): IReadCell {
  let value = cell.value as unknown;

  // A formula counts as what it worked out to, a link or styled text as its words
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    if ('richText' in value) {
      const { richText } = value as ExcelJS.CellRichTextValue;

      value = richText.map((part) => part.text).join('');
    } else if ('hyperlink' in value) {
      value = (value as ExcelJS.CellHyperlinkValue).text;
    } else if ('formula' in value || 'sharedFormula' in value) {
      value = (value as { result?: unknown }).result ?? null;
    }
  }

  if (typeof value === 'string') value = value.trim() || null;
  if (typeof value === 'boolean') value = String(value);

  const isPlain =
    value === null || typeof value === 'string' || typeof value === 'number';

  return {
    value: isPlain ? (value as string | number | null) : null,
    isPercent: (cell.numFmt ?? '').includes('%'),
    isUnreadable: !isPlain && value !== undefined,
  };
}

/**
 * Reads the sheets of an .xlsx file that are wanted. `maxRows` says how many filled rows a sheet
 * may have, and null that it is not read at all. Only columns with a heading are read.
 */
export async function readWorkbook(
  file: Buffer,
  maxRows: (sheetName: string, isFirst: boolean) => number | null,
): Promise<IReadSheet[]> {
  assertSensibleZip(file);

  const workbook = new ExcelJS.Workbook();

  // The library's own errors say nothing a person could use
  try {
    await workbook.xlsx.load(file as unknown as ArrayBuffer);
  } catch {
    throw notExcel();
  }

  return workbook.worksheets.flatMap((sheet, index) => {
    const limit = maxRows(sheet.name, index === 0);

    if (limit === null) return [];

    const columns: number[] = [];
    const headings: string[] = [];

    sheet.getRow(1).eachCell((cell, column) => {
      const heading = String(toReadCell(cell).value ?? '');

      if (heading && columns.length < MAX_COLUMNS) {
        columns.push(column);
        headings.push(heading);
      }
    });

    const rows: IReadSheet['rows'] = [];

    sheet.eachRow((row, number) => {
      if (number === 1) return;

      const cells = columns.map((column) => toReadCell(row.getCell(column)));

      if (cells.every((c) => c.value === null && !c.isUnreadable)) return;

      if (rows.length >= limit) {
        throw new AppError(
          400,
          'import.too_many_rows',
          `The ${sheet.name} sheet has too many rows.`,
          { sheet: sheet.name, max: limit },
        );
      }

      rows.push({ row: number, cells });
    });

    return [{ name: sheet.name, headings, rows }];
  });
}
