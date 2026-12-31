import Papa from 'papaparse';
import type { Sheet } from './parser';

export type { Sheet };
export type Mode = 'lost' | 'fee' | 'qc';
export type DateFormat = 'dmy' | 'mdy';
export type Slot = {
  file: string;
  sheets: Sheet[];
  sheet: number;
  head: number;
  map: Record<string, number>;
};
export type Status = 'Urgent' | 'Claimable' | 'Window expired' | 'Date unknown';
export type Issue = {
  id: string;
  sku: string;
  type: string;
  expected: number;
  actual: number;
  loss: number;
  elapsed: number | null;
  daysLeft: number | null;
  status: Status;
  reason: string;
};
export type Result = {
  scanned: number;
  issues: Issue[];
  warnings: string[];
  missingGrnCount: number;
};
export type Settings = {
  windowDays: number;
  threshold: number;
  tags: string;
  deliveredTags: string;
  refundTypes: string;
  creditTypes: string;
  priceTypes: string;
  commissionTypes: string;
  shippingTypes: string;
  feesIncludeGst: boolean;
  includeMissingGrn: boolean;
  requireLostStatus: boolean;
  dateFormat: DateFormat;
  referenceDate?: string;
};

export const DEFAULT_SETTINGS: Record<Mode, Settings> = {
  lost: {
    windowDays: 120,
    threshold: 5,
    tags: 'lost, undelivered, not delivered, missing, in transit, rto',
    deliveredTags: 'delivered, received, restocked, returned to seller, rts, rto delivered',
    refundTypes: 'refund, customer return, reversal',
    creditTypes: 'reimbursement, safe-t, safe t, spf, claim, compensation, adjustment credit',
    priceTypes: 'principal, product sales, item price, sale amount, selling price',
    commissionTypes: 'commission, referral fee, fixed fee, closing fee, marketplace fee',
    shippingTypes: 'shipping, weight handling, easy ship, pick and pack, reverse shipping',
    feesIncludeGst: true,
    includeMissingGrn: true,
    requireLostStatus: true,
    dateFormat: 'dmy',
  },
  fee: {
    windowDays: 45,
    threshold: 5,
    tags: 'lost, undelivered, not delivered, missing, in transit, rto',
    deliveredTags: 'delivered, received, restocked, returned to seller, rts, rto delivered',
    refundTypes: 'refund, customer return, reversal',
    creditTypes: 'reimbursement, safe-t, safe t, spf, claim, compensation',
    priceTypes: 'principal, product sales, item price, sale amount, selling price',
    commissionTypes: 'commission, referral fee, fixed fee, closing fee, marketplace fee',
    shippingTypes: 'shipping, weight handling, easy ship, pick and pack, logistics',
    feesIncludeGst: true,
    includeMissingGrn: true,
    requireLostStatus: true,
    dateFormat: 'dmy',
  },
  qc: {
    windowDays: 30,
    threshold: 5,
    tags: 'lost, undelivered, not delivered, missing, in transit, rto',
    deliveredTags: 'delivered, received, restocked, returned to seller, rts, rto delivered',
    refundTypes: 'refund, customer return, reversal',
    creditTypes: 'reimbursement, safe-t, safe t, spf, claim, compensation',
    priceTypes: 'principal, product sales, item price',
    commissionTypes: 'commission, referral fee, fixed fee',
    shippingTypes: 'shipping, weight handling, easy ship',
    feesIncludeGst: true,
    includeMissingGrn: true,
    requireLostStatus: true,
    dateFormat: 'dmy',
  },
};

// field: [label, header keywords ordered best-first]
export const F: Record<string, [string, string]> = {
  order: ['Order ID', 'order id|orderid|order no|order number|order item id|sub order no|suborder id|channel order id'],
  sku: ['SKU / EAN', 'sku|seller sku|msku|asin|fsn|ean|item sku'],
  date: ['Order / return date', 'return delivered date|return date|order date|posted date|settlement date|dispatch date|date'],
  status: ['Return / delivery status', 'return status|delivery status|tracking status|order status|disposition|status'],
  rowType: ['Row / transaction type (long format)', 'transaction type|row type|txn type|event type|entry type|amount type'],
  rowDesc: ['Amount description (optional, long format)', 'amount description|fee name|fee type|description'],
  amount: ['Signed amount (₹, long format)', 'amount|net amount|transaction amount|settlement amount'],
  refund: ['Refund debited (₹)', 'refund amount|refund debit|refunded|customer refund|refund'],
  credit: ['Reimbursement credited (₹)', 'reimburs|safe t|safe-t|spf|claim credit|claim amount|compensation'],
  price: ['Selling price, line total (₹)', 'selling price|item price|sale amount|principal|product sales|gross sales'],
  qty: ['Quantity', 'quantity|qty|units|shipped qty'],
  commission: ['Charged commission (₹)', 'commission|referral fee|marketplace fee|fixed fee'],
  shipping: ['Charged shipping fee (₹)', 'shipping fee|weight handling|easy ship|pick and pack|shipping|logistics'],
  pct: ['Expected commission %', 'commission %|commission percent|commission rate|expected commission'],
  expShip: ['Expected shipping fee per unit (₹)', 'expected shipping|agreed shipping|shipping rate|shipping fee'],
  po: ['PO number', 'po number|po no|po id|purchase order|po'],
  sent: ['Dispatched qty', 'dispatched qty|dispatch qty|shipped qty|po qty|invoiced qty|dispatched'],
  grn: ['GRN accepted qty', 'grn qty|accepted qty|received qty|grn quantity|received quantity|accepted'],
  cost: ['Unit landing price (₹)', 'unit landing|landing price|unit price|cost price|base cost|landing'],
  penalty: ['Additional deduction (₹)', 'deduction|penalty|debit note|shortage deduction|chargeback'],
};

const lostSlot = {
  req: ['order'],
  opt: ['sku', 'date', 'status', 'refund', 'credit', 'rowType', 'rowDesc', 'amount'],
};

export const MODES: Record<Mode, { name: string; slots: { title: string; req: string[]; opt: string[] }[] }> = {
  lost: {
    name: 'Lost returns',
    slots: [
      { title: 'Returns / orders file', ...lostSlot },
      { title: 'Settlements / payments file (skip if combined)', ...lostSlot },
    ],
  },
  fee: {
    name: 'Fee & weight slab',
    slots: [
      {
        title: 'Settlement / fee file',
        req: ['order', 'sku'],
        opt: ['price', 'commission', 'shipping', 'rowType', 'rowDesc', 'amount', 'qty', 'date'],
      },
      { title: 'SKU rate card', req: ['sku', 'pct', 'expShip'], opt: [] },
    ],
  },
  qc: {
    name: 'PO vs GRN shortage',
    slots: [
      { title: 'Dispatched PO file', req: ['po', 'sku', 'sent', 'cost'], opt: ['date'] },
      { title: 'Platform GRN / payout file', req: ['po', 'sku', 'grn'], opt: ['penalty'] },
    ],
  },
};

export const isLongSlot = (s: Slot): boolean =>
  s.map.amount >= 0 && (s.map.rowType >= 0 || s.map.rowDesc >= 0);

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim()} `;

/** Fuzzy-match spreadsheet headers to expected LeakGuard fields. */
export function suggest(headers: string[], keys: string[]): Record<string, number> {
  const used = new Set<number>();
  const map = Object.fromEntries(
    keys.map(k => {
      let best = -1;
      let top = 0;
      F[k][1].split('|').forEach((w, rank) =>
        headers.forEach((h, i) => {
          const n = norm(h);
          // Require exact word match for generic 'amount' so it doesn't hijack 'Refund Amount'
          const allowSubstring = k !== 'amount';
          const score = used.has(i) ? 0 : n === ` ${w} ` ? 100 - rank : allowSubstring && n.includes(` ${w}`) ? 50 - rank : 0;
          if (score > top) {
            top = score;
            best = i;
          }
        }),
      );
      if (best >= 0) used.add(best);
      return [k, best];
    }),
  );

  // Never turn a wide file (no generic Amount column) into long-format accidentally
  if (map.amount === -1) {
    if ('rowType' in map) map.rowType = -1;
    if ('rowDesc' in map) map.rowDesc = -1;
  }
  return map;
}

/** Return the first missing required field error, or null when ready to audit. */
export function missing(mode: Mode, slots: (Slot | null)[], cfg?: Partial<Settings>): string | null {
  const defs = MODES[mode].slots;
  if (mode === 'lost' ? !slots.some(Boolean) : !(slots[0] && slots[1])) {
    return 'Upload the required files first.';
  }
  for (const [i, s] of slots.entries()) {
    const k = s && defs[i].req.find(reqKey => !(s.map[reqKey] >= 0));
    if (k) return `Map "${F[k][0]}" in ${defs[i].title}.`;
  }

  if (mode === 'lost') {
    const hasWideAmounts = slots.some(s => s && (s.map.refund >= 0 || s.map.credit >= 0));
    const hasLongAmounts = slots.some(s => s && isLongSlot(s));
    if (!hasWideAmounts && !hasLongAmounts) {
      return 'Map "Refund debited" / "Reimbursement credited", OR map "Signed amount" + "Row type / Amount description".';
    }
    const hasStatus = slots.some(s => s && s.map.status >= 0);
    if ((cfg?.requireLostStatus ?? true) && !hasStatus) {
      return 'Map "Return / delivery status" in at least one file (or uncheck "Require lost status" in Advanced rules).';
    }
  }

  if (mode === 'fee') {
    const s = slots[0]!;
    const wideFee = s.map.price >= 0 && s.map.commission >= 0 && s.map.shipping >= 0;
    const longFee = isLongSlot(s);
    if (!wideFee && !longFee) {
      return 'Map Price + Commission + Shipping columns, OR map "Signed amount" + "Row type / Amount description" in Settlement file.';
    }
  }

  return null;
}

/** Parse currency/numeric text (handles INR, commas, %, Unicode minus, and parentheses). */
export function num(raw: string): number | null {
  const normalized = raw
    .replace(/\u2212/g, '-')
    .replace(/₹|rs\.?|inr|,|\s|%/gi, '')
    .replace(/^\((.*)\)$/, '-$1');
  if (!normalized || /^-+$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : NaN;
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

/** Parse calendar dates (ISO, Indian DMY, optional MDY, and named months with IST/UTC offsets). */
export function parseDate(raw: string, dateFormat: DateFormat = 'dmy'): number | null {
  const v = raw.trim();
  if (!v) return null;

  const utc = (y: number, m: number, d: number): number | null => {
    const fullYear = y < 100 ? 2000 + y : y;
    const t = Date.UTC(fullYear, m - 1, d);
    const dt = new Date(t);
    return dt.getUTCFullYear() === fullYear && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? t : null;
  };

  let m = v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]|$)/);
  if (m) return utc(+m[1], +m[2], +m[3]);

  m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:\s|$)/);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const y = +m[3];
    return dateFormat === 'mdy' ? utc(y, a, b) : utc(y, b, a);
  }

  m = v.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})\b/);
  if (m) {
    const mon = MONTHS[m[2].toLowerCase()];
    if (mon) return utc(+m[3], mon, +m[1]);
  }
  m = v.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{2,4})\b/);
  if (m) {
    const mon = MONTHS[m[1].toLowerCase()];
    if (mon) return utc(+m[3], mon, +m[2]);
  }

  const stripped = v.replace(/\b(?:IST|GMT|UTC)\b/gi, '').trim();
  const parsed = Date.parse(stripped);
  if (Number.isNaN(parsed)) return null;
  const d = new Date(parsed);
  return utc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

const parseKeywords = (raw: string) =>
  raw.toLowerCase().split(',').map(t => t.trim()).filter(Boolean);

const matchesAny = (value: string, keywords: string[]) => {
  const normalized = value.toLowerCase().replace(/[_-]+/g, ' ');
  return keywords.some(k => normalized.includes(k.replace(/[_-]+/g, ' ')));
};

function matchesDelivered(status: string, deliveredKeywords: string[]): boolean {
  const lower = status.toLowerCase().trim();
  if (!lower) return false;
  const sanitized = lower.replace(/\b(?:un|not[\s_-]+)delivered\b/g, '').trim();
  return deliveredKeywords.some(k => {
    if (k === 'delivered') return /\bdelivered\b/.test(sanitized);
    if (k === 'rts') return /\brts\b/.test(sanitized);
    return sanitized.includes(k);
  });
}

function matchesLost(status: string, lostKeywords: string[], deliveredKeywords: string[]): boolean {
  if (matchesDelivered(status, deliveredKeywords)) return false;
  const lower = status.toLowerCase();
  return lostKeywords.some(k => lower.includes(k));
}

function detectNegativeConvention(slot: Slot, field: string): boolean {
  const idx = slot.map[field];
  if (idx === undefined || idx < 0) return false;
  let neg = 0;
  let pos = 0;
  for (const row of slot.sheets[slot.sheet].rows.slice(slot.head + 1, slot.head + 201)) {
    const val = num((row[idx] ?? '').trim());
    if (val === null || Number.isNaN(val) || val === 0) continue;
    if (val < 0) neg++;
    else pos++;
  }
  return neg > pos;
}

function detectLongNegativeConvention(slot: Slot, keywords: string[]): boolean {
  const amtIdx = slot.map.amount;
  if (amtIdx === undefined || amtIdx < 0) return true;
  let neg = 0;
  let pos = 0;
  for (const row of slot.sheets[slot.sheet].rows.slice(slot.head + 1, slot.head + 401)) {
    const t = `${slot.map.rowType >= 0 ? (row[slot.map.rowType] ?? '') : ''} ${slot.map.rowDesc >= 0 ? (row[slot.map.rowDesc] ?? '') : ''}`.trim();
    if (!matchesAny(t, keywords)) continue;
    const val = num((row[amtIdx] ?? '').trim());
    if (val === null || Number.isNaN(val) || val === 0) continue;
    if (val < 0) neg++;
    else pos++;
  }
  return neg >= pos;
}

/** Run the selected payout/leakage reconciliation audit across uploaded slots. */
export function audit(mode: Mode, slots: (Slot | null)[], cfg: Settings): Result {
  const bad: string[] = [];
  const warnings: string[] = [];
  const issues: Issue[] = [];
  let missingGrnCount = 0;

  let today: number;
  if (cfg.referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(cfg.referenceDate)) {
    const [y, m, d] = cfg.referenceDate.split('-').map(Number);
    today = Date.UTC(y, m - 1, d);
  } else {
    const now = new Date();
    today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  }

  const clean = (s: string) => s.replace(/^["']+|["']+$/g, '').replace(/^SKU:/i, '').trim().toUpperCase();

  const each = (
    slot: Slot,
    fn: (r: { s: (k: string) => string; n: (k: string, blankZero?: boolean) => number | null }) => void,
  ) =>
    slot.sheets[slot.sheet].rows.slice(slot.head + 1).forEach((cells, idx) => {
      if (!cells.some(v => v.trim())) return;
      const s = (k: string) => {
        const col = slot.map[k];
        return col !== undefined && col >= 0 ? (cells[col] ?? '').trim() : '';
      };
      fn({
        s,
        n: (k, blankZero) => {
          const rawVal = s(k);
          const v = num(rawVal);
          if (v === null && blankZero) return 0;
          if (v === null || Number.isNaN(v)) {
            bad.push(`${slot.file} row ${slot.head + idx + 2}: ${F[k][0]} is ${rawVal ? `"${rawVal}"` : 'blank'}`);
            return null;
          }
          return Math.round(v * 100);
        },
      });
    });

  const add = (x: Omit<Issue, 'elapsed' | 'daysLeft' | 'status'>, date: number | null) => {
    const elapsed = date === null ? null : Math.floor((today - date) / 864e5);
    const daysLeft = elapsed === null ? null : cfg.windowDays - elapsed;
    const status: Status =
      daysLeft === null ? 'Date unknown' : daysLeft < 0 ? 'Window expired' : daysLeft < 15 ? 'Urgent' : 'Claimable';
    issues.push({ ...x, elapsed, daysLeft, status });
  };

  let scanned = 0;

  if (mode === 'lost') {
    const lostTags = parseKeywords(cfg.tags);
    const delivTags = parseKeywords(cfg.deliveredTags);
    const refundTypes = parseKeywords(cfg.refundTypes);
    const creditTypes = parseKeywords(cfg.creditTypes);

    type OrderState = {
      sku: string;
      date: number | null;
      latestStatus: string;
      latestStatusDate: number | null;
      sawLost: string;
      sawDelivered: boolean;
      refund: number[];
      credit: number[];
    };

    const orders = new Map<string, OrderState>();
    const skip = new Set<string>();
    const statusMapped = slots.some(s => s && s.map.status >= 0);

    slots.forEach((slot, fIdx) => {
      if (!slot) return;
      const longMode = isLongSlot(slot);
      const negLongRefund = longMode && detectLongNegativeConvention(slot, refundTypes);
      const negWideRefund = !longMode && detectNegativeConvention(slot, 'refund');
      const negWideCredit = !longMode && detectNegativeConvention(slot, 'credit');

      each(slot, r => {
        const id = clean(r.s('order'));
        if (!id) return;

        const o = orders.get(id) ?? {
          sku: '',
          date: null,
          latestStatus: '',
          latestStatusDate: null,
          sawLost: '',
          sawDelivered: false,
          refund: [0, 0],
          credit: [0, 0],
        };
        orders.set(id, o);

        const rowDate = parseDate(r.s('date'), cfg.dateFormat);
        o.sku ||= r.s('sku');
        if (rowDate !== null && (o.date === null || rowDate < o.date)) {
          o.date = rowDate;
        }

        const st = r.s('status');
        if (st) {
          const isNewer = o.latestStatusDate === null || (rowDate !== null && rowDate >= o.latestStatusDate);
          if (isNewer) {
            o.latestStatus = st;
            if (rowDate !== null) o.latestStatusDate = rowDate;
          }
          if (matchesDelivered(st, delivTags)) {
            o.sawDelivered = true;
          } else if (matchesLost(st, lostTags, delivTags)) {
            o.sawLost = st;
          }
        }

        if (longMode) {
          const combinedType = `${r.s('rowType')} ${r.s('rowDesc')}`.trim();
          const amt = r.n('amount', true);
          if (amt === null) {
            skip.add(id);
            return;
          }
          if (matchesAny(combinedType, creditTypes)) {
            o.credit[fIdx] += amt;
          } else if (matchesAny(combinedType, refundTypes)) {
            // Preserve signs so commission reversals (+59) or refund reversals (+500) offset debits (-500)
            o.refund[fIdx] += negLongRefund ? -amt : amt;
          }
        }

        if (slot.map.refund >= 0 || slot.map.credit >= 0) {
          const refund = slot.map.refund >= 0 ? r.n('refund', true) : 0;
          const credit = slot.map.credit >= 0 ? r.n('credit', true) : 0;
          if (refund === null || credit === null) {
            skip.add(id);
            return;
          }
          o.refund[fIdx] += negWideRefund ? -refund : refund;
          o.credit[fIdx] += negWideCredit ? -credit : credit;
        }
      });
    });

    scanned = orders.size;
    orders.forEach((o, id) => {
      if (skip.has(id)) return;
      const refund = Math.max(0, ...o.refund);
      const credit = Math.max(0, ...o.credit);
      const shortfall = refund - credit;
      if (shortfall <= cfg.threshold * 100) return;

      const latestIsDelivered = o.latestStatus ? matchesDelivered(o.latestStatus, delivTags) : false;
      if (latestIsDelivered || (o.sawDelivered && !matchesLost(o.latestStatus, lostTags, delivTags))) {
        return;
      }

      if (cfg.requireLostStatus && statusMapped && !o.sawLost) {
        return;
      }

      const type = credit > 0 ? 'Partial reimbursement shortfall' : 'Unreimbursed refund';
      const statusLabel = o.latestStatus || o.sawLost || 'No lost status column';
      const reason = credit > 0
        ? `Refund debited, status "${statusLabel}", only partial reimbursement credited. File shortfall appeal.`
        : `Refund debited, status "${statusLabel}", no reimbursement credited in uploaded files.`;

      add(
        { id, sku: o.sku, type, expected: refund, actual: credit, loss: shortfall, reason },
        o.latestStatusDate ?? o.date,
      );
    });
  } else if (mode === 'fee') {
    const rates = new Map<string, { pct: number; ship: number }>();
    each(slots[1]!, r => {
      const pct = r.n('pct');
      const ship = r.n('expShip');
      const sku = clean(r.s('sku'));
      if (sku && pct !== null && ship !== null) {
        rates.set(sku, { pct: pct / 100, ship });
      }
    });

    const feeSlot = slots[0]!;
    const longMode = isLongSlot(feeSlot);
    const priceTypes = parseKeywords(cfg.priceTypes);
    const commTypes = parseKeywords(cfg.commissionTypes);
    const shipTypes = parseKeywords(cfg.shippingTypes);
    const negCom = longMode ? detectLongNegativeConvention(feeSlot, commTypes) : detectNegativeConvention(feeSlot, 'commission');
    const negShip = longMode ? detectLongNegativeConvention(feeSlot, shipTypes) : detectNegativeConvention(feeSlot, 'shipping');

    type FeeLine = {
      id: string;
      sku: string;
      price: number;
      com: number;
      ship: number;
      qtyFromPrice: number;
      maxQty: number;
      date: number | null;
      bad: boolean;
    };

    const lines = new Map<string, FeeLine>();
    each(feeSlot, r => {
      const id = clean(r.s('order'));
      const sku = clean(r.s('sku'));
      if (!id || !sku) return;

      const combinedType = longMode ? `${r.s('rowType')} ${r.s('rowDesc')}`.trim() : '';

      const key = `${id}|${sku}`;
      const l = lines.get(key) ?? {
        id,
        sku,
        price: 0,
        com: 0,
        ship: 0,
        qtyFromPrice: 0,
        maxQty: 1,
        date: null,
        bad: false,
      };
      lines.set(key, l);

      const qtyVal = feeSlot.map.qty >= 0 ? r.n('qty', true) : 0;
      if (qtyVal === null) {
        l.bad = true;
        return;
      }
      const rowQty = qtyVal > 0 ? qtyVal / 100 : 0;
      if (rowQty > l.maxQty) l.maxQty = rowQty;

      if (longMode) {
        const amt = r.n('amount', true);
        if (amt === null) {
          l.bad = true;
          return;
        }
        if (matchesAny(combinedType, priceTypes)) {
          l.price += amt;
          if (amt > 0 && rowQty > 0) l.qtyFromPrice += rowQty;
        } else if (matchesAny(combinedType, commTypes)) {
          l.com += negCom ? -amt : amt;
        } else if (matchesAny(combinedType, shipTypes)) {
          l.ship += negShip ? -amt : amt;
        }
      } else {
        const price = r.n('price', true);
        const com = r.n('commission', true);
        const ship = r.n('shipping', true);
        if (price === null || com === null || ship === null) {
          l.bad = true;
          return;
        }
        l.price += price;
        l.com += negCom ? -com : com;
        l.ship += negShip ? -ship : ship;
        if (price > 0 && rowQty > 0) l.qtyFromPrice += rowQty;
      }

      const d = parseDate(r.s('date'), cfg.dateFormat);
      if (d !== null && l.date === null) l.date = d;
    });

    let noRate = 0;
    let noPrice = 0;
    const gstMult = cfg.feesIncludeGst ? 1.18 : 1;
    scanned = new Set([...lines.values()].map(l => l.id)).size;

    lines.forEach(l => {
      if (l.bad) return;
      const rate = rates.get(l.sku);
      if (!rate) {
        noRate++;
        return;
      }
      if (l.price <= 0) {
        noPrice++;
        return;
      }
      const effQty = l.qtyFromPrice > 0 ? l.qtyFromPrice : l.maxQty;
      const expC = Math.round(((l.price * rate.pct) / 100) * gstMult);
      const expS = Math.round(rate.ship * effQty * gstMult);
      const actC = Math.max(0, l.com);
      const actS = Math.max(0, l.ship);
      const overC = Math.max(0, actC - expC);
      const overS = Math.max(0, actS - expS);

      if (overC + overS > cfg.threshold * 100) {
        const type = [overC && 'Commission', overS && 'Shipping / weight slab'].filter(Boolean).join(' + ') + ' overcharge';
        add(
          {
            id: l.id,
            sku: l.sku,
            type,
            expected: expC + expS,
            actual: actC + actS,
            loss: overC + overS,
            reason: `${type} vs rate card (${cfg.feesIncludeGst ? 'incl. 18% GST' : 'excl. GST'}, qty ${effQty}). Request fee recalculation.`,
          },
          l.date,
        );
      }
    });

    if (noRate) warnings.push(`${noRate} order lines skipped: SKU not in rate card.`);
    if (noPrice) warnings.push(`${noPrice} order lines skipped: zero/negative net selling price (cancelled or refunded).`);
  } else {
    type QcLine = {
      po: string;
      sku: string;
      sent: number;
      expectedVal: number;
      grn: number;
      pen: number;
      date: number | null;
      bad: boolean;
      seen: boolean;
    };

    const lines = new Map<string, QcLine>();
    const k = (po: string, sku: string) => `${clean(po)}|${clean(sku)}`;

    each(slots[0]!, r => {
      if (!r.s('po')) return;
      const po = clean(r.s('po'));
      const sku = clean(r.s('sku'));
      const key = k(po, sku);
      const l = lines.get(key) ?? {
        po,
        sku,
        sent: 0,
        expectedVal: 0,
        grn: 0,
        pen: 0,
        date: null,
        bad: false,
        seen: false,
      };
      lines.set(key, l);
      const sent = r.n('sent');
      const cost = r.n('cost');
      if (sent === null || cost === null) {
        l.bad = true;
        return;
      }
      const units = sent / 100;
      l.sent += units;
      l.expectedVal += Math.round(units * cost);
      const d = parseDate(r.s('date'), cfg.dateFormat);
      if (d !== null && l.date === null) l.date = d;
    });

    each(slots[1]!, r => {
      const l = lines.get(k(r.s('po'), r.s('sku')));
      if (!l) return;
      const grn = r.n('grn');
      const pen = r.n('penalty', true);
      if (grn === null || pen === null) {
        l.bad = true;
        return;
      }
      l.seen = true;
      l.grn += grn / 100;
      l.pen += Math.abs(pen);
    });

    scanned = new Set([...lines.values()].map(l => l.po)).size;
    lines.forEach(l => {
      if (l.bad) return;
      if (!l.seen) {
        missingGrnCount++;
        if (cfg.includeMissingGrn && l.expectedVal > 0) {
          add(
            {
              id: l.po,
              sku: l.sku,
              type: 'Missing GRN / Unaccounted PO',
              expected: l.expectedVal,
              actual: 0,
              loss: l.expectedVal,
              reason: `Dispatched ${l.sent} units with no GRN entry in uploaded payout file. Verify delivery & raise missing-GRN dispute.`,
            },
            l.date,
          );
        }
        return;
      }

      const avgCost = l.sent > 0 ? l.expectedVal / l.sent : 0;
      const short = Math.max(0, l.sent - l.grn);
      const loss = Math.round(short * avgCost) + l.pen;
      if (loss > 0) {
        const type = short > 0 && l.pen > 0 ? 'GRN shortage + penalty' : short > 0 ? 'GRN shortage' : 'Penalty deduction';
        add(
          {
            id: l.po,
            sku: l.sku,
            type,
            expected: l.expectedVal,
            actual: l.expectedVal - loss,
            loss,
            reason: `${short ? `${short} units short in GRN. Attach signed POD & invoice.` : 'No quantity shortage.'}${l.pen ? ' Dispute additional deduction.' : ''}`,
          },
          l.date,
        );
      }
    });

    if (missingGrnCount && !cfg.includeMissingGrn) {
      warnings.push(`${missingGrnCount} dispatched PO lines had no GRN row and were excluded. Enable "Flag POs missing from GRN" to include them.`);
    } else if (missingGrnCount) {
      warnings.push(`${missingGrnCount} dispatched PO lines had no matching GRN entry and were flagged as "Missing GRN". Confirm GRN payout cutoff before filing very recent POs.`);
    }
  }

  if (bad.length) {
    warnings.push(`${bad.length} unreadable values; affected rows were excluded. First: ${bad.slice(0, 3).join('; ')}`);
  }

  issues.sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9));
  return { scanned, issues, warnings, missingGrnCount };
}

/** Generate synthetic sample datasets in memory for immediate browser testing. */
export function demo(mode: Mode): Slot[] {
  const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
  const make = (file: string, keys: string[], n: number, row: (i: number) => (string | number)[]): Slot => ({
    file,
    sheet: 0,
    head: 0,
    map: Object.fromEntries(keys.map((k, i) => [k, i])),
    sheets: [{ name: 'Demo', rows: [keys.map(k => F[k][0]), ...Array.from({ length: n }, (_, i) => row(i).map(String))] }],
  });

  const id = (i: number) => `DEMO-${1000 + i}`;
  const sku = (i: number) => `SKU-${'ABCD'[i % 4]}`;
  const price = (i: number) => 400 + (i % 6) * 100;

  if (mode === 'lost') {
    return [
      make('demo-returns.csv', ['order', 'sku', 'date', 'status'], 60, i => [
        id(i),
        sku(i),
        ago((i * 7) % 130),
        i % 3 === 0 ? 'Lost in transit' : i % 7 === 0 ? 'Undelivered' : 'Delivered',
      ]),
      make('demo-settlements.csv', ['order', 'refund', 'credit'], 60, i => [
        id(i),
        -price(i),
        i % 12 === 0 ? price(i) : i % 9 === 0 ? Math.round(price(i) * 0.4) : 0,
      ]),
    ];
  }
  if (mode === 'fee') {
    return [
      make('demo-fees.csv', ['order', 'sku', 'price', 'commission', 'shipping', 'qty', 'date'], 60, i => [
        id(i),
        sku(i),
        price(i),
        +(price(i) * 0.1 * 1.18 + (i % 5 ? 0 : 48)).toFixed(2),
        +(60 * 1.18 + (i % 7 ? 0 : 32)).toFixed(2),
        1,
        ago(i),
      ]),
      make('demo-rates.csv', ['sku', 'pct', 'expShip'], 4, i => [sku(i), 10, 60]),
    ];
  }
  return [
    make('demo-po.csv', ['po', 'sku', 'sent', 'cost', 'date'], 40, i => [
      `DEMO-PO-${i}`,
      sku(i),
      50,
      80 + (i % 4) * 25,
      ago(i * 2),
    ]),
    make('demo-grn.csv', ['po', 'sku', 'grn', 'penalty'], 38, i => [
      `DEMO-PO-${i}`,
      sku(i),
      50 - (i % 4 ? 0 : 3 + (i % 5)),
      i % 11 ? 0 : 150,
    ]),
  ];
}

/** Export flagged issues as formula-safe UTF-8 CSV. */
export const toCsv = (issues: Issue[]): string =>
  '\ufeff' +
  Papa.unparse(
    issues.map(x => ({
      'Order / PO': x.id,
      SKU: x.sku,
      Issue: x.type,
      'Expected INR': (x.expected / 100).toFixed(2),
      'Actual INR': (x.actual / 100).toFixed(2),
      'Claim INR': (x.loss / 100).toFixed(2),
      'Days elapsed': x.elapsed ?? '',
      'Days left': x.daysLeft ?? '',
      Window: x.status,
      'Claim reason': x.reason,
    })),
    { escapeFormulae: true },
  );

/** Generate a starter CSV template for Rate Card or Dispatched PO files. */
export function templateCsv(kind: 'rate' | 'po'): string {
  if (kind === 'rate') {
    return (
      '\ufeff' +
      Papa.unparse([
        { SKU: 'SKU-EXAMPLE-1', 'Expected Commission %': '10', 'Expected Shipping Fee': '60' },
        { SKU: 'SKU-EXAMPLE-2', 'Expected Commission %': '15', 'Expected Shipping Fee': '75' },
      ])
    );
  }
  return (
    '\ufeff' +
    Papa.unparse([
      { 'PO Number': 'PO-2026-001', 'SKU / EAN': 'SKU-EXAMPLE-1', 'Dispatched Qty': '100', 'Unit Landing Price': '120', 'Dispatch Date': '2026-12-01' },
      { 'PO Number': 'PO-2026-002', 'SKU / EAN': 'SKU-EXAMPLE-2', 'Dispatched Qty': '50', 'Unit Landing Price': '240', 'Dispatch Date': '2026-12-05' },
    ])
  );
}

const fmtInr = (paise: number): string =>
  (paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const PORTAL_TICKET_META: Record<Mode, { label: string; route: string; proof: string }> = {
  lost: {
    label: 'Reimbursement / SPF Claim',
    route: 'Amazon Seller Central → Manage SAFE-T Claims (or Seller Support) · Flipkart Seller Hub → Payments / Help → SPF Claims',
    proof: 'Order invoice + return pickup/RTO tracking POD (plus unboxing photo/video if damaged/wrong item).',
  },
  fee: {
    label: 'Fee / Weight-Slab Recalculation',
    route: 'Amazon Seller Central → Seller Support → Fee / Cubiscan Re-measurement · Flipkart Seller Hub → Help → Commission / Shipping Dispute',
    proof: 'Category rate card + box-on-scale weight/dimension photos showing shipping label & AWB.',
  },
  qc: {
    label: 'PO vs GRN Short-Payout Dispute',
    route: 'Blinkit / Zepto / Instamart Vendor Portal → Reconciliation / Debit Notes → Raise PO Dispute',
    proof: 'Dispatch tax invoice + signed dark-store/warehouse POD or gate-entry receipt.',
  },
};

/** Build a ready-to-paste Seller Support claim text for a single Order ID or PO. */
export function buildSingleTicket(issue: Issue, mode: Mode): string {
  const meta = PORTAL_TICKET_META[mode];
  const windowLabel =
    issue.daysLeft === null
      ? 'Verify claim deadline in portal'
      : issue.daysLeft < 0
        ? `Window expired (${Math.abs(issue.daysLeft)}d past cutoff — check exception policy)`
        : `${issue.daysLeft}d left in default window`;

  return [
    `Subject: ${meta.label} — ${issue.id} (${issue.sku || 'N/A'}) — ₹${fmtInr(issue.loss)}`,
    '',
    'Hello Seller Support / Finance Team,',
    '',
    `Order / PO ID: ${issue.id}`,
    `SKU: ${issue.sku || 'N/A'}`,
    `Issue: ${issue.type}`,
    `Expected: ₹${fmtInr(issue.expected)} | Recorded: ₹${fmtInr(issue.actual)} | Net Claim: ₹${fmtInr(issue.loss)}`,
    `Window Status: ${windowLabel}`,
    `Details: ${issue.reason}`,
    '',
    `Attach before submitting: ${meta.proof}`,
    `Where to submit: ${meta.route}`,
  ].join('\n');
}

/** Build a ready-to-paste Seller Support claim summary email/ticket text. */
export function buildClaimTemplate(issues: Issue[], mode: Mode): string {
  const claimable = issues.filter(x => x.status !== 'Window expired');
  const totalInr = fmtInr(claimable.reduce((acc, x) => acc + x.loss, 0));
  const topLines = claimable
    .slice(0, 15)
    .map(
      (x, idx) =>
        `${idx + 1}. ${x.id} (${x.sku || 'N/A'}) — ${x.type} | Claim: ₹${(x.loss / 100).toFixed(2)}${x.daysLeft !== null ? ` (${x.daysLeft}d left)` : ''}`,
    )
    .join('\n');
  const extra = claimable.length > 15 ? `\n...plus ${claimable.length - 15} more items in the attached CSV.` : '';

  const subject =
    mode === 'qc'
      ? `Dispute: PO vs GRN Shortage & Deductions — Total ₹${totalInr}`
      : mode === 'fee'
        ? `Fee & Weight-Slab Recalculation Request — Total ₹${totalInr}`
        : `Reimbursement Request: Unreturned / Lost Orders — Total ₹${totalInr}`;

  return `Subject: ${subject}\n\nHello Seller Support / Finance Team,\n\nPlease review the following ${claimable.length} reconciled discrepancies totaling ₹${totalInr}:\n\n${topLines}${extra}\n\nSupporting breakdown CSV is attached. Kindly credit the verified reimbursement to our next settlement cycle.\n\nRegards,\n[Your Brand Name / Seller ID]`;
}
