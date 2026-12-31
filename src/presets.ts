import { DEFAULT_SETTINGS, type Mode, type Settings } from './engine';

export type BuiltinPreset = {
  id: string;
  label: string;
  mode: Mode;
  note: string;
  settings: Partial<Settings>;
};

export const BUILTIN_PRESETS: BuiltinPreset[] = [
  {
    id: 'flipkart-lost',
    label: 'Flipkart Lost Returns (120d)',
    mode: 'lost',
    note: 'Sets 120-day Flipkart SPF lost-in-transit window and Indian DMY dates.',
    settings: {
      ...DEFAULT_SETTINGS.lost,
      windowDays: 120,
      tags: 'lost, undelivered, not delivered, missing, in transit, rto',
    },
  },
  {
    id: 'amazon-safet',
    label: 'Amazon Easy-Ship / FBA Lost (15d)',
    mode: 'lost',
    note: 'Supports Amazon long-format transaction rows (Refund / REVERSAL_REIMBURSEMENT) with 15-day SAFE-T window.',
    settings: {
      ...DEFAULT_SETTINGS.lost,
      windowDays: 15,
      tags: 'lost, undelivered, not delivered, missing, in transit, damaged by carrier',
    },
  },
  {
    id: 'marketplace-fee-gst',
    label: 'Amazon / Flipkart Fee & Weight Audit (18% GST)',
    mode: 'fee',
    note: 'Applies ×1.18 GST multiplier to base rate cards so tax is never flagged as an overcharge.',
    settings: {
      ...DEFAULT_SETTINGS.fee,
      feesIncludeGst: true,
      threshold: 5,
    },
  },
  {
    id: 'blinkit-zepto-grn',
    label: 'Blinkit / Zepto PO vs GRN (30d)',
    mode: 'qc',
    note: 'Flags short GRN quantities, debit penalties, and dispatched POs missing from the GRN sheet.',
    settings: {
      ...DEFAULT_SETTINGS.qc,
      windowDays: 30,
      includeMissingGrn: true,
    },
  },
];

// Stores column header names (not raw column numbers) so reordered exports still match cleanly
export type SavedMappingPreset = {
  id: string;
  name: string;
  mode: Mode;
  slotHeaderMaps: (Record<string, string> | null)[];
  settings: Settings;
  savedAt: string;
};

const STORAGE_KEY = 'leakguard.savedPresets.v2';

/** Load user-saved column mapping presets safely from localStorage. */
export function loadSavedPresets(): SavedMappingPreset[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedMappingPreset[]) : [];
  } catch {
    return [];
  }
}

/** Persist a header-based column mapping preset into localStorage. */
export function saveMappingPreset(preset: SavedMappingPreset): SavedMappingPreset[] {
  const existing = loadSavedPresets().filter(p => p.name.toLowerCase() !== preset.name.toLowerCase());
  const next = [preset, ...existing].slice(0, 20);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private mode failures gracefully
  }
  return next;
}

/** Remove a saved mapping preset by id from localStorage. */
export function deleteMappingPreset(id: string): SavedMappingPreset[] {
  const next = loadSavedPresets().filter(p => p.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
