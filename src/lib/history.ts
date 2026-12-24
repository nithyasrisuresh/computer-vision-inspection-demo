import type { InspectionRecord } from './types';

const STORAGE_KEY = 'cv-inspection-history-v1';

export const DEMO_SEED_RECORDS: InspectionRecord[] = [
  {
    id: 'seed-1',
    timestamp: '2026-12-20T09:14:00.000Z',
    source: 'Sample · Mostly pure batch (demo seed)',
    objectCount: 40,
    purity: 0.902,
    passGate: 0.85,
    verdict: 'PASS',
    processingMs: 42,
    demoSeed: true,
  },
  {
    id: 'seed-2',
    timestamp: '2026-12-20T09:16:00.000Z',
    source: 'Sample · Contaminated batch (demo seed)',
    objectCount: 44,
    purity: 0.461,
    passGate: 0.85,
    verdict: 'FAIL',
    processingMs: 47,
    demoSeed: true,
  },
  {
    id: 'seed-3',
    timestamp: '2026-12-20T09:18:00.000Z',
    source: 'Sample · Mixed batch (demo seed)',
    objectCount: 48,
    purity: 0.608,
    passGate: 0.85,
    verdict: 'FAIL',
    processingMs: 51,
    demoSeed: true,
  },
];

export function loadHistory(): InspectionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEMO_SEED_RECORDS];
    const parsed = JSON.parse(raw) as InspectionRecord[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...DEMO_SEED_RECORDS];
  } catch {
    return [...DEMO_SEED_RECORDS];
  }
}

export function saveHistory(records: InspectionRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 100)));
  } catch {
    // Storage may be unavailable (private mode); history is best-effort.
  }
}

export function resetHistory(): InspectionRecord[] {
  const seeds = [...DEMO_SEED_RECORDS];
  saveHistory(seeds);
  return seeds;
}

export interface HistoryStats {
  total: number;
  passRate: number;
  averagePurity: number;
  averageProcessingMs: number;
}

export function historyStats(records: InspectionRecord[]): HistoryStats {
  if (records.length === 0) {
    return { total: 0, passRate: 0, averagePurity: 0, averageProcessingMs: 0 };
  }
  return {
    total: records.length,
    passRate: records.filter((r) => r.verdict === 'PASS').length / records.length,
    averagePurity: records.reduce((s, r) => s + r.purity, 0) / records.length,
    averageProcessingMs: records.reduce((s, r) => s + r.processingMs, 0) / records.length,
  };
}
