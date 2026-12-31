import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { parseExcelBuffer, parseFileBuffer, parseTextSpreadsheet } from './parser';

describe('parser', () => {
  it('parses Excel serial dates without IST/UTC -1 day drift and preserves percentages', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Order Date', 'Commission %', 'Amount'],
      [new Date(2026, 3, 15, 0, 0, 0), 0.18, 1250],
    ]);
    ws.B2.z = '0%';
    XLSX.utils.book_append_sheet(wb, ws, 'Settlements');
    const uint8 = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const sheets = parseExcelBuffer(uint8);
    expect(sheets).toHaveLength(1);
    expect(sheets[0].name).toBe('Settlements');
    expect(sheets[0].rows[1]).toEqual(['2026-04-15', '18', '1250']);
  });

  it('strips UTF-8 BOM from CSV files', () => {
    const sheets = parseTextSpreadsheet('\uFEFFOrder ID,Amount\nORD-1,500');
    expect(sheets[0].rows[0][0]).toBe('Order ID');
    expect(sheets[0].rows[1]).toEqual(['ORD-1', '500']);
  });

  it('rejects malformed quoted CSVs and empty files', () => {
    expect(() => parseTextSpreadsheet('Order ID,Note\nORD-1,"unclosed quote')).toThrow(/broken quotes/i);
    const emptyBuf = new TextEncoder().encode('Order ID,Amount\n').buffer;
    expect(() => parseFileBuffer('empty.csv', emptyBuf)).toThrow(/No data rows/i);
  });
});
