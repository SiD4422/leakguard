import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export type Sheet = { name: string; rows: string[][] };

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Format a parsed Excel serial date code as YYYY-MM-DD without local timezone shift. */
function formatExcelSerial(serial: number, date1904: boolean): string | null {
  const parsed = XLSX.SSF.parse_date_code(serial, { date1904 });
  if (!parsed || !parsed.y || !parsed.m || !parsed.d) return null;
  return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
}

/** Parse delimited text (CSV, TSV, TXT) into normalized string matrix sheets. */
export function parseTextSpreadsheet(text: string): Sheet[] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const result = Papa.parse<string[]>(cleaned, { skipEmptyLines: false });
  if (result.errors.some(err => err.type === 'Quotes')) {
    throw new Error('The file has broken quotes. Re-export it as UTF-8 CSV and retry.');
  }
  return [{
    name: 'CSV',
    rows: result.data.map(row => row.map(cell => (cell ?? '').toString())),
  }];
}

/** Parse Excel workbook (.xlsx/.xls) preserving calendar dates without timezone drift. */
export function parseExcelBuffer(buffer: ArrayBuffer): Sheet[] {
  const wb = XLSX.read(buffer, { cellDates: false, cellNF: true });
  const date1904 = Boolean(wb.Workbook?.WBProps?.date1904);

  return wb.SheetNames.map(name => {
    const ws = wb.Sheets[name];
    for (const addr of Object.keys(ws)) {
      if (addr.startsWith('!')) continue;
      const cell = ws[addr] as XLSX.CellObject | undefined;
      if (!cell) continue;

      if (cell.t === 'n' && typeof cell.v === 'number') {
        const fmt = typeof cell.z === 'string' ? cell.z : '';
        if (fmt && XLSX.SSF.is_date(fmt)) {
          const iso = formatExcelSerial(cell.v, date1904);
          if (iso) {
            cell.v = iso;
            cell.t = 's';
            // Clear z/w so sheet_to_json({ raw: true }) does not re-parse date strings into Invalid Date
            delete cell.z;
            delete cell.w;
            continue;
          }
        }
        if (typeof cell.w === 'string' && cell.w.trim().endsWith('%')) {
          cell.v = String(+(cell.v * 100).toFixed(4));
          cell.t = 's';
          delete cell.w;
        }
      }
    }

    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      raw: true,
      defval: '',
      blankrows: true,
    });

    const rows = rawRows.map(row =>
      row.map(val => {
        if (val instanceof Date) {
          if (Number.isNaN(val.getTime())) return '';
          return `${val.getUTCFullYear()}-${pad2(val.getUTCMonth() + 1)}-${pad2(val.getUTCDate())}`;
        }
        return val === null || val === undefined ? '' : String(val);
      }),
    );

    return { name, rows };
  });
}

/** Parse either a delimited text file or an Excel workbook from an ArrayBuffer. */
export function parseFileBuffer(fileName: string, buffer: ArrayBuffer): Sheet[] {
  let sheets: Sheet[];
  if (/\.(csv|tsv|txt)$/i.test(fileName)) {
    const text = new TextDecoder('utf-8').decode(buffer);
    sheets = parseTextSpreadsheet(text);
  } else if (/\.xlsx?$/i.test(fileName)) {
    sheets = parseExcelBuffer(buffer);
  } else {
    throw new Error('Use a CSV, TSV, TXT, or Excel (.xlsx/.xls) file.');
  }

  if (!sheets.some(s => s.rows.filter(r => r.some(c => c.trim() !== '')).length > 1)) {
    throw new Error('No data rows found in this file.');
  }
  return sheets;
}
