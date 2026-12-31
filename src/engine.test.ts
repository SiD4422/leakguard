import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  audit,
  buildClaimTemplate,
  buildSingleTicket,
  demo,
  missing,
  num,
  parseDate,
  suggest,
  templateCsv,
  toCsv,
  type Settings,
  type Slot,
} from './engine';

const makeSlot = (file: string, keys: string[], rows: (string | number)[][]): Slot => ({
  file,
  sheet: 0,
  head: 0,
  map: Object.fromEntries(keys.map((k, idx) => [k, idx])),
  sheets: [{ name: 'Sheet1', rows: [keys, ...rows.map(r => r.map(String))] }],
});

const baseCfg = (mode: 'lost' | 'fee' | 'qc', overrides: Partial<Settings> = {}): Settings => ({
  ...DEFAULT_SETTINGS[mode],
  referenceDate: '2026-05-01',
  ...overrides,
});

describe('num and parseDate', () => {
  it('parses INR, parentheses negatives, and Unicode minus', () => {
    expect(num('₹1,250.50')).toBe(1250.5);
    expect(num('(450.00)')).toBe(-450);
    expect(num('−300')).toBe(-300);
    expect(num('-')).toBeNull();
    expect(Number.isNaN(num('N/A'))).toBe(true);
  });

  it('parses Indian DMY, MDY, ISO timestamps, and IST named months accurately', () => {
    expect(parseDate('03/04/2026', 'dmy')).toBe(Date.UTC(2026, 3, 3));
    expect(parseDate('03/04/2026', 'mdy')).toBe(Date.UTC(2026, 2, 4));
    expect(parseDate('2026-04-15T14:30:00+05:30')).toBe(Date.UTC(2026, 3, 15));
    expect(parseDate('15-Apr-2026 10:30:00 IST')).toBe(Date.UTC(2026, 3, 15));
    expect(parseDate('Apr 15, 2026 GMT')).toBe(Date.UTC(2026, 3, 15));
    expect(parseDate('31/02/2026', 'dmy')).toBeNull();
  });
});

describe('lost returns reconciliation', () => {
  it('flags partial reimbursements and ignores orders later delivered back', () => {
    const returnsSlot = makeSlot(
      'returns.csv',
      ['order', 'sku', 'date', 'status'],
      [
        ['ORD-1', 'SKU-A', '2026-04-01', 'Lost in transit'],
        ['ORD-2', 'SKU-B', '2026-04-02', 'Lost in transit'],
        ['ORD-2', 'SKU-B', '2026-04-10', 'Delivered'],
        ['ORD-3', 'SKU-C', '2026-04-03', 'Undelivered'],
        ['ORD-4', 'SKU-D', '2026-04-04', 'RTO Delivered'],
      ],
    );
    const settleSlot = makeSlot(
      'settlements.csv',
      ['order', 'refund', 'credit'],
      [
        ['ORD-1', -1200, 400],
        ['ORD-2', -900, 0],
        ['ORD-3', -700, 0],
        ['ORD-4', -600, 0],
      ],
    );

    const res = audit('lost', [returnsSlot, settleSlot], baseCfg('lost'));
    expect(res.issues.map(x => [x.id, x.type, x.loss])).toEqual([
      ['ORD-1', 'Partial reimbursement shortfall', 80000],
      ['ORD-3', 'Unreimbursed refund', 70000],
    ]);
  });

  it('auto-pivots raw Amazon long-format rows including other-transaction + REVERSAL_REIMBURSEMENT', () => {
    const statusSlot = makeSlot('returns.csv', ['order', 'sku', 'date', 'status'], [['AMZ-101', 'SKU-1', '2026-04-15', 'In Transit'], ['AMZ-102', 'SKU-2', '2026-04-18', 'RTO In Transit']]);
    const longSlot = makeSlot(
      'amazon-tx.csv',
      ['order', 'sku', 'rowType', 'rowDesc', 'amount'],
      [
        ['AMZ-101', 'SKU-1', 'Order', 'Principal', 1500],
        ['AMZ-101', 'SKU-1', 'Refund', 'Principal', -1500],
        ['AMZ-101', 'SKU-1', 'other-transaction', 'REVERSAL_REIMBURSEMENT', 500],
        ['AMZ-102', 'SKU-2', 'Refund', 'Principal', -800],
      ],
    );

    const res = audit('lost', [statusSlot, longSlot], baseCfg('lost', { windowDays: 30 }));
    expect(res.issues).toHaveLength(2);
    expect(res.issues.find(x => x.id === 'AMZ-102')?.loss).toBe(80000);
    expect(res.issues.find(x => x.id === 'AMZ-101')?.loss).toBe(100000);
  });

  it('nets commission reversals inside Refund blocks and ignores fully reversed refunds', () => {
    const statusSlot = makeSlot(
      'returns.csv',
      ['order', 'sku', 'date', 'status'],
      [
        ['AMZ-NET', 'SKU-1', '2026-04-15', 'Lost in transit'],
        ['AMZ-REV', 'SKU-2', '2026-04-15', 'Lost in transit'],
      ],
    );
    const longSlot = makeSlot(
      'amazon-tx.csv',
      ['order', 'sku', 'rowType', 'rowDesc', 'amount'],
      [
        // Refund -500 principal + +59 commission credited back => real net debit is 441
        ['AMZ-NET', 'SKU-1', 'Refund', 'Principal', -500],
        ['AMZ-NET', 'SKU-1', 'Refund', 'Commission', 59],
        // Refund -500 fully reversed by +500 => net 0 => must not flag
        ['AMZ-REV', 'SKU-2', 'Refund', 'Principal', -500],
        ['AMZ-REV', 'SKU-2', 'Refund', 'Reversal', 500],
      ],
    );

    const res = audit('lost', [statusSlot, longSlot], baseCfg('lost'));
    expect(res.issues.map(x => [x.id, x.loss])).toEqual([['AMZ-NET', 44100]]);
  });
});

describe('fee and weight-slab mode', () => {
  it('respects 18% GST toggle and sums multi-row quantities properly', () => {
    const feeSlot = makeSlot(
      'fees.csv',
      ['order', 'sku', 'price', 'commission', 'shipping', 'qty', 'date'],
      [
        ['ORD-OK', 'SKU-A', 1000, -118, -70.8, 1, '2026-04-20'],
        ['ORD-MULTI', 'SKU-A', 500, -59, -100, 1, '2026-04-20'],
        ['ORD-MULTI', 'SKU-A', 500, -59, -100, 1, '2026-04-20'],
        ['ORD-REV', 'SKU-A', 1000, -118, -70.8, 1, '2026-04-20'],
        ['ORD-REV', 'SKU-A', -1000, 118, 70.8, 1, '2026-04-22'],
      ],
    );
    const rateSlot = makeSlot('rates.csv', ['sku', 'pct', 'expShip'], [['SKU-A', 10, 60]]);

    const res = audit('fee', [feeSlot, rateSlot], baseCfg('fee', { feesIncludeGst: true }));
    expect(res.issues).toHaveLength(1);
    expect(res.issues[0].id).toBe('ORD-MULTI');
    expect(res.issues[0].loss).toBe(5840);
  });

  it('supports long-format fee rows with rowType + rowDesc and skips cancelled net-zero orders', () => {
    const longFeeSlot = makeSlot(
      'long-fees.csv',
      ['order', 'sku', 'rowType', 'rowDesc', 'amount', 'qty', 'date'],
      [
        ['ORD-LF1', 'SKU-A', 'Order', 'Principal', 1000, 1, '2026-04-20'],
        ['ORD-LF1', 'SKU-A', 'Order', 'Commission', -177, '', '2026-04-20'],
        ['ORD-LF1', 'SKU-A', 'Order', 'Weight Handling Fee', -70.8, '', '2026-04-20'],
        ['ORD-CANCEL', 'SKU-A', 'Order', 'Principal', 1000, 1, '2026-04-20'],
        ['ORD-CANCEL', 'SKU-A', 'Refund', 'Principal', -1000, 1, '2026-04-21'],
      ],
    );
    const rateSlot = makeSlot('rates.csv', ['sku', 'pct', 'expShip'], [['SKU-A', 10, 60]]);

    const res = audit('fee', [longFeeSlot, rateSlot], baseCfg('fee', { feesIncludeGst: true }));
    expect(res.issues).toHaveLength(1);
    expect(res.issues[0].id).toBe('ORD-LF1');
    expect(res.issues[0].type).toBe('Commission overcharge');
    expect(res.issues[0].loss).toBe(5900);
  });

  it('handles positive-signed long-format fee columns properly', () => {
    const posLongFee = makeSlot(
      'pos-long-fees.csv',
      ['order', 'sku', 'rowType', 'rowDesc', 'amount', 'qty', 'date'],
      [
        ['ORD-POS1', 'SKU-A', 'Order', 'Principal', 1000, 1, '2026-04-20'],
        ['ORD-POS1', 'SKU-A', 'Order', 'Commission', 177, '', '2026-04-20'],
        ['ORD-POS1', 'SKU-A', 'Order', 'Weight Handling Fee', 70.8, '', '2026-04-20'],
      ],
    );
    const rateSlot = makeSlot('rates.csv', ['sku', 'pct', 'expShip'], [['SKU-A', 10, 60]]);

    const res = audit('fee', [posLongFee, rateSlot], baseCfg('fee', { feesIncludeGst: true }));
    expect(res.issues).toHaveLength(1);
    expect(res.issues[0].loss).toBe(5900);
  });
});

describe('quick commerce PO vs GRN mode', () => {
  it('flags missing GRN POs when enabled and excludes them with warning when disabled', () => {
    const poSlot = makeSlot(
      'po.csv',
      ['po', 'sku', 'sent', 'cost', 'date'],
      [
        ['PO-1', 'SKU-A', 10, 100, '2026-04-15'],
        ['PO-MISSING', 'SKU-B', 20, 50, '2026-04-16'],
      ],
    );
    const grnSlot = makeSlot('grn.csv', ['po', 'sku', 'grn', 'penalty'], [['PO-1', 'SKU-A', 8, 50]]);

    const withMissing = audit('qc', [poSlot, grnSlot], baseCfg('qc', { includeMissingGrn: true }));
    expect(withMissing.missingGrnCount).toBe(1);
    expect(withMissing.issues).toHaveLength(2);
    expect(withMissing.issues.find(x => x.id === 'PO-MISSING')?.loss).toBe(100000);
    expect(withMissing.issues.find(x => x.id === 'PO-1')?.loss).toBe(25000);

    const withoutMissing = audit('qc', [poSlot, grnSlot], baseCfg('qc', { includeMissingGrn: false }));
    expect(withoutMissing.issues).toHaveLength(1);
    expect(withoutMissing.warnings[0]).toMatch(/had no GRN row/);
  });
});

describe('exports, header matching, and demo sanity', () => {
  it('escapes formula injection prefixes in CSV export and generates claim template', () => {
    const csv = toCsv([
      {
        id: '=CMD()',
        sku: 'SKU-1',
        type: 'Unreimbursed refund',
        expected: 50000,
        actual: 0,
        loss: 50000,
        elapsed: 10,
        daysLeft: 110,
        status: 'Claimable',
        reason: '+alert',
      },
    ]);
    expect(csv).toContain("'=CMD()");
    expect(csv).toContain("'+alert");

    const draft = buildClaimTemplate(
      [
        {
          id: 'ORD-99',
          sku: 'SKU-1',
          type: 'Unreimbursed refund',
          expected: 50000,
          actual: 0,
          loss: 50000,
          elapsed: 10,
          daysLeft: 110,
          status: 'Claimable',
          reason: 'Lost',
        },
      ],
      'lost',
    );
    expect(draft).toContain('ORD-99');
    expect(draft).toContain('500.00');

    const single = buildSingleTicket(
      {
        id: 'PO-4410',
        sku: 'SKU-QC',
        type: 'GRN shortage',
        expected: 120000,
        actual: 80000,
        loss: 40000,
        elapsed: 12,
        daysLeft: 18,
        status: 'Claimable',
        reason: '4 units short in GRN.',
      },
      'qc',
    );
    expect(single).toContain('PO-4410');
    expect(single).toContain('400.00');
    expect(single).toContain('18d left in default window');
    expect(single).toContain('signed dark-store/warehouse POD');
  });

  it('does not turn a wide file into long format when only Transaction Type + Refund Amount exist', () => {
    const mapped = suggest(
      ['Order ID', 'Transaction Type', 'Refund Amount'],
      ['order', 'refund', 'rowType', 'amount'],
    );
    expect(mapped.refund).toBe(2);
    expect(mapped.amount).toBe(-1);
    expect(mapped.rowType).toBe(-1);
  });

  it('produces valid non-empty audits for all 3 demo modes', () => {
    for (const m of ['lost', 'fee', 'qc'] as const) {
      const slots = demo(m);
      expect(missing(m, slots, DEFAULT_SETTINGS[m])).toBeNull();
      const res = audit(m, slots, DEFAULT_SETTINGS[m]);
      expect(res.issues.length).toBeGreaterThan(0);
    }
  });

  it('generates valid rate/PO templates and processes 20,000 rows cleanly', () => {
    expect(templateCsv('rate')).toContain('Expected Commission %');
    expect(templateCsv('po')).toContain('PO Number');

    const rows = Array.from({ length: 20_000 }, (_, i) => [
      `ORD-${i}`,
      `SKU-${i % 20}`,
      '2026-04-10',
      i % 25 === 0 ? 'Lost in transit' : 'Delivered',
      -500,
      0,
    ]);
    const bigSlot = makeSlot('big.csv', ['order', 'sku', 'date', 'status', 'refund', 'credit'], rows);
    const res = audit('lost', [bigSlot, null], baseCfg('lost'));
    expect(res.scanned).toBe(20_000);
    expect(res.issues).toHaveLength(800);
  });
});
