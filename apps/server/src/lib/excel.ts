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

// An .xlsx file is a zip. A small one can unpack into gigabytes, so the sizes it declares are added
// up before it is opened.
const MAX_UNPACKED_BYTES = 60 * 1024 * 1024;
const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;

function notExcel(): AppError {
  return new AppError(
    400,
    'import.not_excel',
    'This is not an Excel file (.xlsx).',
  );
}

function assertSensibleZip(file: Buffer): void {
  // The end record is in the last 22 bytes, or a little before when the zip has a comment
  let end = file.length - 22;

  while (end >= 0 && file.readUInt32LE(end) !== END_OF_DIRECTORY) end -= 1;

  if (end < 0) throw notExcel();

  const entries = file.readUInt16LE(end + 10);
  let at = file.readUInt32LE(end + 16);
  let total = 0;

  for (let i = 0; i < entries; i += 1) {
    if (at + 46 > file.length || file.readUInt32LE(at) !== DIRECTORY_ENTRY) {
      throw notExcel();
    }

    total += file.readUInt32LE(at + 24);
    at +=
      46 +
      file.readUInt16LE(at + 28) +
      file.readUInt16LE(at + 30) +
      file.readUInt16LE(at + 32);
  }

  if (total > MAX_UNPACKED_BYTES) {
    throw new AppError(413, 'import.too_big', 'This file is too big.');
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

/** Reads every sheet of an .xlsx file. `maxRows` says how many filled rows a sheet may have. */
export async function readWorkbook(
  file: Buffer,
  maxRows: (sheetName: string) => number,
): Promise<IReadSheet[]> {
  assertSensibleZip(file);

  const workbook = new ExcelJS.Workbook();

  // The library's own errors say nothing a person could use
  try {
    await workbook.xlsx.load(file as unknown as ArrayBuffer);
  } catch {
    throw notExcel();
  }

  return workbook.worksheets.map((sheet) => {
    const header = sheet.getRow(1);
    const width = header.cellCount;
    const headings = Array.from({ length: width }, (_, i) =>
      String(toReadCell(header.getCell(i + 1)).value ?? ''),
    );
    const rows: IReadSheet['rows'] = [];

    sheet.eachRow((row, number) => {
      if (number === 1) return;

      const cells = Array.from({ length: width }, (_, i) =>
        toReadCell(row.getCell(i + 1)),
      );

      if (cells.every((c) => c.value === null && !c.isUnreadable)) return;

      if (rows.length >= maxRows(sheet.name)) {
        throw new AppError(
          400,
          'import.too_many_rows',
          `The ${sheet.name} sheet has too many rows.`,
          { sheet: sheet.name, max: maxRows(sheet.name) },
        );
      }

      rows.push({ row: number, cells });
    });

    return { name: sheet.name, headings, rows };
  });
}
