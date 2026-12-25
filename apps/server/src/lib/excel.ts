import ExcelJS from 'exceljs';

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
