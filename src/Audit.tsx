import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  DEFAULT_SETTINGS,
  F,
  MODES,
  buildClaimTemplate,
  buildSingleTicket,
  demo,
  isLongSlot,
  missing,
  suggest,
  templateCsv,
  toCsv,
  type DateFormat,
  type Mode,
  type Result,
  type Settings,
  type Sheet,
  type Slot,
} from './engine';

export type AuditLeadSummary = {
  mode: Mode;
  scanned: number;
  flagged: number;
  claimableInr: string;
  urgentInr: string;
  isDemo: boolean;
};

const PORTAL_FILING_GUIDE: Record<Mode, { title: string; steps: string[] }> = {
  lost: {
    title: 'How to submit Amazon SAFE-T / Flipkart SPF reimbursement claims',
    steps: [
      'Amazon: Seller Central → Orders → Manage SAFE-T Claims (for Easy-Ship/Self-Ship returns) or Help → FBA Inventory / Reimbursements; paste the row ticket text.',
      'Flipkart: Seller Hub → Payments → SPF Claims (or Help Center → Returns/Payments); export CSV or file Order IDs within 120d for Lost-in-Transit (14d + unboxing photos if damaged).',
      'Always attach order invoice + courier return handover/RTO tracking proof so claims are approved on first review.',
    ],
  },
  fee: {
    title: 'How to submit commission & weight-slab overcharge disputes',
    steps: [
      'Download the filtered Claim CSV above so every Order ID, Expected Fee, Actual Charged Fee, and Overcharge ₹ is itemized in one sheet.',
      'Amazon / Flipkart: Open Seller Support → Fee / Weight & Dimension Re-measurement dispute; attach your category rate card plus packed box weight/dimension photos showing the AWB.',
      'Do not close the ticket until support confirms both a historical credit note and a SKU master weight correction.',
    ],
  },
  qc: {
    title: 'How to dispute Blinkit / Zepto / Instamart PO vs GRN shortages',
    steps: [
      'Confirm PO dispatch date is past the portal GRN posting cutoff (typically 3–5 days after delivery) so in-transit stock is excluded.',
      'Vendor Portal → Reconciliation / Debit Notes → Raise PO Dispute using each row’s Copy ticket text or batch CSV.',
      'Attach tax invoice + warehouse/dark-store signed delivery challan (POD) or gate entry stamp for short quantities and penalty reversals.',
    ],
  },
};
import type { WorkerRequest, WorkerResponse } from './parse.worker';
import {
  BUILTIN_PRESETS,
  deleteMappingPreset,
  loadSavedPresets,
  saveMappingPreset,
  type SavedMappingPreset,
} from './presets';

const inr = (p: number) => (p / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });

const headerRow = (rows: string[][]) => {
  const counts = rows.slice(0, 15).map(r => r.filter(v => v.trim()).length);
  return Math.max(0, counts.indexOf(Math.max(...counts)));
};

let nextWorkerReqId = 1;

function callWorker(req: { kind: 'parse'; file: File } | { kind: 'audit'; mode: Mode; slots: (Slot | null)[]; cfg: Settings }) {
  return new Promise<WorkerResponse>((resolve, reject) => {
    const id = nextWorkerReqId++;
    const worker = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      worker.terminate();
      if (e.data.kind === 'error') reject(new Error(e.data.error));
      else resolve(e.data);
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error('Could not process this file in the background worker.'));
    };
    const payload: WorkerRequest = { ...req, id };
    worker.postMessage(payload);
  });
}

function triggerCsvDownload(csvText: string, fileName: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csvText], { type: 'text/csv' }));
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function Audit({
  mode,
  onRequestRecovery,
}: {
  mode: Mode;
  onRequestRecovery?: (summary: AuditLeadSummary) => void;
}) {
  const def = MODES[mode];
  const [slots, setSlots] = useState<(Slot | null)[]>([null, null]);
  const [isDemo, setDemo] = useState(false);
  const [cfg, setCfg] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS[mode] }));
  const [activePreset, setActivePreset] = useState<string>('');
  const [savedPresets, setSavedPresets] = useState<SavedMappingPreset[]>(() =>
    loadSavedPresets().filter(p => p.mode === mode),
  );
  const [presetName, setPresetName] = useState('');
  const [presetMsg, setPresetMsg] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const blocked = missing(mode, slots, cfg);
  const modePresets = BUILTIN_PRESETS.filter(p => p.mode === mode);
  const activePresetObj = modePresets.find(p => p.id === activePreset) ?? null;
  const lostMissingStatusOnly =
    mode === 'lost' &&
    slots.some(Boolean) &&
    !slots.some(s => s && s.map.status >= 0) &&
    slots.some(s => s && (s.map.refund >= 0 || s.map.credit >= 0 || isLongSlot(s)));

  const put = (i: number, s: Slot | null) => {
    setResult(null);
    setSlots(old => old.map((o, j) => (j === i ? s : o)));
  };

  const remap = (i: number, sheets: Sheet[], file: string, sheet: number, head: number) => {
    const headers = sheets[sheet]?.rows[head] ?? [];
    put(i, {
      file,
      sheets,
      sheet,
      head,
      map: suggest(headers, [...def.slots[i].req, ...def.slots[i].opt]),
    });
  };

  async function upload(i: number, file?: File) {
    if (!file) return;
    setError('');
    setPresetMsg('');
    setBusy(`Reading ${file.name}…`);
    setResult(null);
    if (isDemo) {
      setSlots([null, null]);
      setDemo(false);
    }
    try {
      const res = await callWorker({ kind: 'parse', file });
      if (res.kind !== 'parse') throw new Error('Unexpected worker response.');
      const sheet = Math.max(0, res.sheets.findIndex(s => s.rows.length > 1));
      remap(i, res.sheets, file.name, sheet, headerRow(res.sheets[sheet].rows));
    } catch (e) {
      put(i, null);
      setError((e as Error).message);
    }
    setBusy('');
  }

  async function run() {
    setError('');
    setBusy('Auditing in background worker…');
    try {
      const res = await callWorker({ kind: 'audit', mode, slots, cfg });
      if (res.kind !== 'audit') throw new Error('Unexpected worker response.');
      setResult(res.result);
    } catch {
      setError('Audit failed. Verify your mapped columns and try again.');
    }
    setBusy('');
  }

  const updateCfg = (patch: Partial<Settings>) => {
    setCfg(prev => ({ ...prev, ...patch }));
    setResult(null);
  };

  const applyBuiltin = (id: string) => {
    const found = modePresets.find(p => p.id === id);
    if (!found) return;
    setActivePreset(id);
    setCfg(prev => ({ ...prev, ...found.settings }));
    setResult(null);
  };

  const handleSavePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    const saved: SavedMappingPreset = {
      id: `${mode}-${Date.now()}`,
      name,
      mode,
      slotHeaderMaps: slots.map(s => {
        if (!s) return null;
        const hdrs = s.sheets[s.sheet]?.rows[s.head] ?? [];
        return Object.fromEntries(Object.entries(s.map).map(([k, colIdx]) => [k, hdrs[colIdx] ?? '']));
      }),
      settings: cfg,
      savedAt: new Date().toISOString().slice(0, 10),
    };
    const all = saveMappingPreset(saved);
    setSavedPresets(all.filter(p => p.mode === mode));
    setPresetName('');
    setPresetMsg(`Saved "${name}" in this browser.`);
  };

  const handleApplySaved = (preset: SavedMappingPreset) => {
    setCfg({ ...preset.settings });
    let partialMismatch = false;
    setSlots(old =>
      old.map((s, idx) => {
        const hdrMap = preset.slotHeaderMaps[idx];
        if (!s || !hdrMap) return s;
        const currentHeaders = s.sheets[s.sheet]?.rows[s.head] ?? [];
        const nextMap = Object.fromEntries(
          Object.keys(s.map).map(k => {
            const savedHeader = hdrMap[k];
            if (!savedHeader) return [k, -1];
            const foundIdx = currentHeaders.indexOf(savedHeader);
            if (foundIdx === -1) partialMismatch = true;
            return [k, foundIdx];
          }),
        );
        return { ...s, map: { ...s.map, ...nextMap } };
      }),
    );
    setPresetMsg(
      partialMismatch
        ? `Loaded "${preset.name}" — some saved columns were missing in this file, check dropdowns.`
        : `Loaded "${preset.name}".`,
    );
    setResult(null);
  };

  const handleDeleteSaved = (id: string) => {
    const all = deleteMappingPreset(id);
    setSavedPresets(all.filter(p => p.mode === mode));
  };

  return (
    <div className="space-y-6">
      <div className="space-y-5 print:hidden">
        {/* Step 1: Preset & Demo Bar */}
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Presets:</span>
              {modePresets.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyBuiltin(p.id)}
                  title={p.note}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    activePreset === p.id
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'fee' && (
                <button
                  type="button"
                  className="btn py-1.5 text-xs"
                  onClick={() => triggerCsvDownload(templateCsv('rate'), 'leakguard-rate-card-template.csv')}
                >
                  Download rate card template
                </button>
              )}
              {mode === 'qc' && (
                <button
                  type="button"
                  className="btn py-1.5 text-xs"
                  onClick={() => triggerCsvDownload(templateCsv('po'), 'leakguard-po-template.csv')}
                >
                  Download PO template
                </button>
              )}
              <button
                type="button"
                className="btn py-1.5 text-xs"
                onClick={() => {
                  setSlots(demo(mode));
                  setDemo(true);
                  setResult(null);
                  setError('');
                }}
              >
                Load sample demo data
              </button>
            </div>
          </div>
          {activePresetObj && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs text-emerald-900">
              <strong>{activePresetObj.label} applied:</strong> {activePresetObj.note}
            </p>
          )}
        </div>

        {/* File Upload + Mapper Cards */}
        <div className="grid gap-4 lg:grid-cols-2">
          {def.slots.map((d, i) => {
            const s = slots[i];
            const headers = s ? (s.sheets[s.sheet]?.rows[s.head] ?? []) : [];
            const previewRows = s ? s.sheets[s.sheet]?.rows.slice(s.head + 1, s.head + 4) ?? [] : [];
            const longUsed = s ? isLongSlot(s) : false;
            const optionalKeys = d.opt.filter(k => k !== 'rowType' && k !== 'rowDesc' && k !== 'amount');
            const longKeys = d.opt.filter(k => k === 'rowType' || k === 'rowDesc' || k === 'amount');

            return (
              <fieldset
                key={i}
                className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  if (!busy) upload(i, e.dataTransfer.files[0]);
                }}
              >
                <legend className="px-1.5 text-sm font-bold text-slate-800">{d.title}</legend>

                <label className="mt-1 flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center transition hover:border-emerald-500 hover:bg-emerald-50/30">
                  <span className="text-sm font-medium text-slate-700">
                    {s ? `Loaded: ${s.file} (drop or click to replace)` : 'Drop CSV/Excel here, or click to browse'}
                  </span>
                  <span className="mt-0.5 text-xs text-slate-500">
                    Processed locally in your browser · Nothing uploaded
                  </span>
                  <input
                    type="file"
                    accept=".csv,.tsv,.txt,.xlsx,.xls"
                    className="sr-only"
                    disabled={!!busy}
                    onChange={e => {
                      upload(i, e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>

                {s && (
                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span>
                        <strong>{Math.max(0, s.sheets[s.sheet].rows.length - s.head - 1).toLocaleString('en-IN')}</strong>{' '}
                        rows below header
                      </span>
                      <button
                        type="button"
                        className="font-medium text-red-700 underline cursor-pointer"
                        onClick={() => put(i, null)}
                      >
                        Remove file
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-3 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <label className="flex items-center gap-1.5 font-medium text-slate-700">
                        Sheet
                        <select
                          className="py-1 text-xs"
                          value={s.sheet}
                          onChange={e => {
                            const nextSheet = +e.target.value;
                            remap(i, s.sheets, s.file, nextSheet, headerRow(s.sheets[nextSheet].rows));
                          }}
                        >
                          {s.sheets.map((x, j) => (
                            <option key={j} value={j}>
                              {x.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5 font-medium text-slate-700">
                        Header row
                        <input
                          type="number"
                          min={1}
                          className="w-18 py-1 text-xs"
                          value={s.head + 1}
                          onChange={e => remap(i, s.sheets, s.file, s.sheet, Math.max(0, +e.target.value - 1))}
                        />
                      </label>
                    </div>

                    {/* 3-Row Live Table Preview */}
                    {headers.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full border-collapse text-left text-[11px]">
                          <thead>
                            <tr className="bg-emerald-50 text-emerald-950">
                              {headers.slice(0, 8).map((h, idx) => (
                                <th key={idx} className="max-w-[9rem] truncate border-b border-emerald-200 px-2 py-1 font-semibold">
                                  {h || `Col ${idx + 1}`}
                                </th>
                              ))}
                              {headers.length > 8 && (
                                <th className="border-b border-emerald-200 px-2 py-1 text-slate-500">
                                  +{headers.length - 8} cols
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {previewRows.map((row, rIdx) => (
                              <tr key={rIdx} className="border-b border-slate-100 last:border-0">
                                {headers.slice(0, 8).map((_, cIdx) => (
                                  <td key={cIdx} className="max-w-[9rem] truncate px-2 py-1 text-slate-600">
                                    {row[cIdx] ?? ''}
                                  </td>
                                ))}
                                {headers.length > 8 && <td className="px-2 py-1 text-slate-400">…</td>}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Required Fields */}
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Required columns</p>
                      {d.req.map(k => (
                        <label key={k} className="grid grid-cols-1 gap-1 sm:grid-cols-2 sm:items-center sm:gap-2">
                          <span className="text-xs font-medium text-slate-800">{F[k][0]} *</span>
                          <select
                            className="py-1.5 text-xs"
                            value={s.map[k]}
                            onChange={e => put(i, { ...s, map: { ...s.map, [k]: +e.target.value } })}
                          >
                            <option value={-1}>Not in this file</option>
                            {headers.map((h, j) => (
                              <option key={j} value={j}>
                                {h || `Column ${j + 1}`}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>

                    {/* Optional Wide Columns */}
                    {optionalKeys.length > 0 && (
                      <div className="space-y-2 border-t border-slate-100 pt-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Amounts, status &amp; dates
                        </p>
                        {optionalKeys.map(k => (
                          <label key={k} className="grid grid-cols-1 gap-1 sm:grid-cols-2 sm:items-center sm:gap-2">
                            <span className="text-xs text-slate-700">{F[k][0]}</span>
                            <select
                              className="py-1.5 text-xs"
                              value={s.map[k]}
                              onChange={e => put(i, { ...s, map: { ...s.map, [k]: +e.target.value } })}
                            >
                              <option value={-1}>Not in this file</option>
                              {headers.map((h, j) => (
                                <option key={j} value={j}>
                                  {h || `Column ${j + 1}`}
                                </option>
                              ))}
                            </select>
                          </label>
                        ))}
                      </div>
                    )}

                    {/* Long-Format Auto-Pivot Fields */}
                    {longKeys.length > 0 && (
                      <details open={longUsed} className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                        <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                          Long-format transaction columns (raw Amazon / unified reports)
                        </summary>
                        <div className="mt-2 space-y-2">
                          {longKeys.map(k => (
                            <label key={k} className="grid grid-cols-1 gap-1 sm:grid-cols-2 sm:items-center sm:gap-2">
                              <span className="text-xs text-slate-700">{F[k][0]}</span>
                              <select
                                className="py-1.5 text-xs"
                                value={s.map[k]}
                                onChange={e => put(i, { ...s, map: { ...s.map, [k]: +e.target.value } })}
                              >
                                <option value={-1}>Not in this file</option>
                                {headers.map((h, j) => (
                                  <option key={j} value={j}>
                                    {h || `Column ${j + 1}`}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                )}
              </fieldset>
            );
          })}
        </div>

        {/* Audit Configuration & Saved Presets */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4">
          {/* Inline one-click settlement-only check when seller has no Status column */}
          {lostMissingStatusOnly && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
              <span>
                No <strong>Return / delivery status</strong> column detected (common in single-file Amazon Transaction
                exports). Run a settlement-only check across all refunds without a reimbursement?
              </span>
              <label className="flex shrink-0 items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={!cfg.requireLostStatus}
                  onChange={e => updateCfg({ requireLostStatus: !e.target.checked })}
                />
                Run settlement-only check
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-4 text-sm">
            <label className="grid gap-1 text-xs font-medium text-slate-700">
              Claim window (days)
              <input
                type="number"
                min={1}
                className="w-28"
                value={cfg.windowDays}
                onChange={e => updateCfg({ windowDays: Math.max(1, +e.target.value || 1) })}
              />
            </label>

            <label className="grid gap-1 text-xs font-medium text-slate-700">
              Date format
              <select
                value={cfg.dateFormat}
                onChange={e => updateCfg({ dateFormat: e.target.value as DateFormat })}
              >
                <option value="dmy">DD/MM/YYYY (India)</option>
                <option value="mdy">MM/DD/YYYY (US)</option>
              </select>
            </label>

            {mode !== 'qc' && (
              <label className="grid gap-1 text-xs font-medium text-slate-700">
                Ignore discrepancies below (₹)
                <input
                  type="number"
                  min={0}
                  className="w-28"
                  value={cfg.threshold}
                  onChange={e => updateCfg({ threshold: Math.max(0, +e.target.value || 0) })}
                />
              </label>
            )}

            {mode === 'fee' && (
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.feesIncludeGst}
                  onChange={e => updateCfg({ feesIncludeGst: e.target.checked })}
                />
                Settlement fees include 18% GST (×1.18)
              </label>
            )}

            {mode === 'qc' && (
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.includeMissingGrn}
                  onChange={e => updateCfg({ includeMissingGrn: e.target.checked })}
                />
                Flag dispatched POs missing from GRN
              </label>
            )}

            <button
              type="button"
              className="btn go ml-auto px-6"
              disabled={!!blocked || !!busy}
              onClick={run}
            >
              {busy ? 'Auditing…' : 'Run audit'}
            </button>
          </div>

          <details className="border-t border-slate-100 pt-3 text-xs text-slate-600">
            <summary className="cursor-pointer font-semibold text-slate-700">
              Advanced keyword rules &amp; saved column presets
            </summary>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {mode === 'lost' && (
                <>
                  <label className="grid gap-1">
                    Lost status keywords (comma separated)
                    <input value={cfg.tags} onChange={e => updateCfg({ tags: e.target.value })} />
                  </label>
                  <label className="grid gap-1">
                    Delivered / override keywords (excluded from lost)
                    <input value={cfg.deliveredTags} onChange={e => updateCfg({ deliveredTags: e.target.value })} />
                  </label>
                  <label className="flex items-center gap-2 md:col-span-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfg.requireLostStatus}
                      onChange={e => updateCfg({ requireLostStatus: e.target.checked })}
                    />
                    Require a lost-status match when a status column is mapped (prevents flagging normal returns)
                  </label>
                </>
              )}

              {(slots.some(Boolean) || savedPresets.length > 0) && (
                <div className="md:col-span-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2.5">
                  {slots.some(Boolean) && (
                    <>
                      <input
                        placeholder="Preset name (e.g. My Amazon Sheet)"
                        aria-label="Preset name"
                        value={presetName}
                        onChange={e => setPresetName(e.target.value)}
                        className="w-full py-1 text-xs sm:w-60"
                      />
                      <button
                        type="button"
                        className="btn py-1 text-xs"
                        disabled={!presetName.trim()}
                        onClick={handleSavePreset}
                      >
                        Save column preset
                      </button>
                    </>
                  )}
                  {savedPresets.map(sp => (
                    <span
                      key={sp.id}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <button
                        type="button"
                        className="font-medium text-emerald-800 hover:underline cursor-pointer disabled:text-slate-400"
                        disabled={!slots.some(Boolean)}
                        title={slots.some(Boolean) ? 'Apply saved column mapping' : 'Upload files first to apply preset'}
                        onClick={() => handleApplySaved(sp)}
                      >
                        Load: {sp.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete preset ${sp.name}`}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        onClick={() => handleDeleteSaved(sp.id)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {presetMsg && <span className="text-emerald-800 font-medium">{presetMsg}</span>}
                </div>
              )}
            </div>
          </details>

          {(busy || blocked) && (
            <p role="status" className="text-xs font-medium text-slate-600">
              {busy || blocked}
            </p>
          )}
          {busy && <progress className="h-1.5 w-full overflow-hidden rounded" aria-label={busy} />}
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs font-medium text-red-800">
              {error}
            </p>
          )}
        </div>
      </div>

      {!result && !busy && (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-sm text-slate-500 print:hidden">
          Flagged claimable discrepancies and summary metrics will appear here after you run the audit.
        </p>
      )}
      {result && <Results r={result} isDemo={isDemo} mode={mode} onRequestRecovery={onRequestRecovery} />}
    </div>
  );
}

function Results({
  r,
  isDemo,
  mode,
  onRequestRecovery,
}: {
  r: Result;
  isDemo: boolean;
  mode: Mode;
  onRequestRecovery?: (summary: AuditLeadSummary) => void;
}) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [issueType, setIssueType] = useState('');
  const [sortBy, setSortBy] = useState<'deadline' | 'amount'>('deadline');
  const [page, setPage] = useState(0);
  const [printing, setPrinting] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedRowKey, setCopiedRowKey] = useState('');
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const done = () => setPrinting(false);
    addEventListener('afterprint', done);
    return () => removeEventListener('afterprint', done);
  }, []);

  const types = Array.from(new Set(r.issues.map(x => x.type)));

  const filtered = r.issues
    .filter(
      x =>
        (!status || x.status === status) &&
        (!issueType || x.type === issueType) &&
        `${x.id} ${x.sku} ${x.type}`.toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      sortBy === 'amount' ? b.loss - a.loss : (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9),
    );

  const sumPaiseBy = (ok: (s: string) => boolean) =>
    r.issues.filter(x => ok(x.status)).reduce((a, x) => a + x.loss, 0);
  const claimableIssues = r.issues.filter(x => x.status !== 'Window expired');
  const claimablePaise = sumPaiseBy(s => s !== 'Window expired');
  const urgentPaise = sumPaiseBy(s => s === 'Urgent');
  const netAfterFeePaise = claimablePaise - Math.round(claimablePaise * 0.15);

  const kpis = [
    [mode === 'qc' ? 'POs scanned' : 'Orders scanned', r.scanned.toLocaleString('en-IN'), 'text-slate-900'],
    ['Flagged discrepancies', r.issues.length.toLocaleString('en-IN'), 'text-slate-900'],
    ['Claimable (excludes expired)', inr(claimablePaise), 'text-emerald-700'],
    ['Urgent (<15 days left)', inr(urgentPaise), 'text-red-700'],
  ];

  const downloadCsv = () =>
    triggerCsvDownload(toCsv(filtered), `${isDemo ? 'DEMO-' : ''}leakguard-${mode}-claims.csv`);

  const copyClaimEmail = async () => {
    try {
      await navigator.clipboard.writeText(buildClaimTemplate(filtered, mode));
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2500);
    } catch {
      setCopiedEmail(false);
    }
  };

  const copySingleRow = async (rowKey: string, issue: Result['issues'][number]) => {
    try {
      await navigator.clipboard.writeText(buildSingleTicket(issue, mode));
      setCopiedRowKey(rowKey);
      setTimeout(() => setCopiedRowKey(cur => (cur === rowKey ? '' : cur)), 2000);
    } catch {
      setCopiedRowKey('');
    }
  };

  const triggerRecoveryCta = () => {
    onRequestRecovery?.({
      mode,
      scanned: r.scanned,
      flagged: claimableIssues.length,
      claimableInr: inr(claimablePaise),
      urgentInr: inr(urgentPaise),
      isDemo,
    });
  };

  const last = Math.max(0, Math.ceil(filtered.length / 50) - 1);
  const portalGuide = PORTAL_FILING_GUIDE[mode];

  return (
    <section className="card space-y-5 p-5 tabular-nums">
      {isDemo && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          Sample demo data loaded — upload your own exported CSV/Excel files above to audit real payouts.
        </p>
      )}

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map(([label, val, color]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <dt className="text-xs font-medium text-slate-600">{label}</dt>
            <dd className={`mt-1 text-2xl font-bold ${color}`}>{val}</dd>
          </div>
        ))}
      </dl>

      {r.warnings.length > 0 && (
        <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
          {r.warnings.map(w => (
            <p key={w}>{w}</p>
          ))}
        </div>
      )}

      {claimablePaise > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-emerald-950">
                {isDemo
                  ? `Sample audit found ${inr(claimablePaise)} across ${claimableIssues.length} claimable sample ${mode === 'qc' ? 'POs' : 'orders'}`
                  : `Found ${inr(claimablePaise)} claimable across ${claimableIssues.length} ${mode === 'qc' ? 'POs' : 'orders'}`}
              </p>
              {urgentPaise > 0 && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                  {inr(urgentPaise)} expires &lt;15d
                </span>
              )}
            </div>
            <p className="text-xs text-emerald-900">
              {isDemo
                ? 'Upload your own sheets above for exact numbers — or book a Done-For-You audit (₹0 upfront · pay 15% only on credited recoveries).'
                : `Estimated Done-For-You split: ~${inr(netAfterFeePaise)} kept by you (15% launch fee only on credited payouts · ₹0 upfront).`}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" className="btn py-1.5 text-xs" onClick={() => setShowGuide(v => !v)}>
              {showGuide ? 'Hide filing guide' : 'How to submit claims'}
            </button>
            {onRequestRecovery && (
              <button type="button" className="btn go py-1.5 text-xs" onClick={triggerRecoveryCta}>
                {isDemo ? 'Book ₹0-upfront audit' : 'Have us recover this (₹0 upfront)'}
              </button>
            )}
          </div>
        </div>
      )}

      {showGuide && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 print:hidden">
          <p className="font-bold text-slate-900">{portalGuide.title}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-4">
            {portalGuide.steps.map(step => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {r.issues.length === 0 ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-5 text-sm text-slate-700">
          <p className="font-bold text-emerald-950">0 unclaimed discrepancies found in these files</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Either all payouts matched cleanly, or double-check two settings above: (1) confirm your mapped columns and
            keyword tags match your report wording, and (2) in Fee mode verify whether{' '}
            <em>Settlement fees include 18% GST</em> matches your rate card.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <input
              placeholder="Search order ID, PO, SKU…"
              value={q}
              onChange={e => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
            <select
              aria-label="Issue type"
              value={issueType}
              onChange={e => {
                setIssueType(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All issue types</option>
              {types.map(t => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select
              aria-label="Window status"
              value={status}
              onChange={e => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All statuses</option>
              {['Urgent', 'Claimable', 'Window expired', 'Date unknown'].map(s => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Sort by"
              value={sortBy}
              onChange={e => setSortBy(e.target.value as 'deadline' | 'amount')}
            >
              <option value="deadline">Sort: Urgent deadline first</option>
              <option value="amount">Sort: Highest ₹ claim</option>
            </select>

            <div className="ml-auto flex flex-wrap gap-2">
              <button type="button" className="btn go" disabled={!filtered.length} onClick={downloadCsv}>
                Export claim CSV
              </button>
              <button type="button" className="btn" disabled={!filtered.length} onClick={copyClaimEmail}>
                {copiedEmail ? 'Copied claim email!' : 'Copy claim email draft'}
              </button>
              <button
                type="button"
                className="btn"
                disabled={!filtered.length}
                onClick={() => {
                  flushSync(() => setPrinting(true));
                  window.print();
                }}
              >
                Print / PDF
              </button>
            </div>
          </div>

          {filtered.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200 print:overflow-visible">
              <table className="w-full min-w-[56rem] text-left text-sm print:min-w-0 print:text-[9px]">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    {[
                      'Order / PO',
                      'SKU',
                      'Issue',
                      'Expected',
                      'Actual',
                      'Claim',
                      'Elapsed',
                      'Window',
                      'Suggested reason',
                      'Ticket',
                    ].map(h => (
                      <th key={h} className="px-3 py-2.5 font-semibold last:print:hidden">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(printing ? filtered : filtered.slice(page * 50, page * 50 + 50)).map((x, i) => {
                    const rowKey = `${x.id}-${x.sku}-${i}`;
                    return (
                      <tr key={rowKey} className="border-b border-slate-100 align-top hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{x.id}</td>
                        <td className="px-3 py-2.5 text-slate-700">{x.sku || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-800">{x.type}</td>
                        <td className="px-3 py-2.5">{inr(x.expected)}</td>
                        <td className="px-3 py-2.5">{inr(x.actual)}</td>
                        <td className="px-3 py-2.5 font-bold text-emerald-700">{inr(x.loss)}</td>
                        <td className="px-3 py-2.5">{x.elapsed !== null ? `${x.elapsed}d` : '—'}</td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                              x.status === 'Urgent'
                                ? 'bg-red-100 text-red-800'
                                : x.status === 'Claimable'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {x.daysLeft !== null ? `${x.daysLeft}d · ` : ''}
                            {x.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{x.reason}</td>
                        <td className="px-3 py-2.5 print:hidden">
                          <button
                            type="button"
                            className="btn py-1 px-2 text-[11px] whitespace-nowrap"
                            onClick={() => copySingleRow(rowKey, x)}
                          >
                            {copiedRowKey === rowKey ? 'Copied!' : 'Copy ticket'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              <span>No flagged rows match your active search/filter across {r.issues.length} total findings.</span>
              <button
                type="button"
                className="btn py-1 text-xs"
                onClick={() => {
                  setQ('');
                  setStatus('');
                  setIssueType('');
                  setPage(0);
                }}
              >
                Clear filters
              </button>
            </div>
          )}

          {last > 0 && (
            <div className="flex items-center gap-3 text-sm print:hidden">
              <button type="button" className="btn" disabled={!page} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <span className="text-slate-600">
                Page {page + 1} of {last + 1}
              </span>
              <button type="button" className="btn" disabled={page >= last} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
