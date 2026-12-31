import { audit, type Mode, type Result, type Settings, type Sheet, type Slot } from './engine';
import { parseFileBuffer } from './parser';

export type WorkerRequest =
  | { id: number; kind: 'parse'; file: File }
  | { id: number; kind: 'audit'; mode: Mode; slots: (Slot | null)[]; cfg: Settings };

export type WorkerResponse =
  | { id: number; kind: 'parse'; sheets: Sheet[] }
  | { id: number; kind: 'audit'; result: Result }
  | { id: number; kind: 'error'; error: string };

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  try {
    if (req.kind === 'parse') {
      const buffer = await req.file.arrayBuffer();
      const sheets = parseFileBuffer(req.file.name, buffer);
      const res: WorkerResponse = { id: req.id, kind: 'parse', sheets };
      self.postMessage(res);
    } else {
      const result = audit(req.mode, req.slots, req.cfg);
      const res: WorkerResponse = { id: req.id, kind: 'audit', result };
      self.postMessage(res);
    }
  } catch (err) {
    const res: WorkerResponse = {
      id: req.id,
      kind: 'error',
      error: err instanceof Error ? err.message : 'Worker processing failed.',
    };
  }
};
