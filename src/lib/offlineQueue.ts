import {ApiError} from './api.ts';

const STORAGE_KEY = 'tsqcb_offline_score_queue_v1';

export interface OfflineScoreEntry {
  key: string; // `${sessionId}::${soldierId}::${exerciseId}`
  sessionId: string;
  sessionTitle: string;
  soldierId: string;
  exerciseId: string;
  inputValue: string;
  isExempt: boolean;
  queuedAt: string;
}

export function loadOfflineQueue(): OfflineScoreEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineScoreEntry[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items: OfflineScoreEntry[]): void {
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore private browsing / storage quota errors
  }
}

export function enqueueOfflineEntries(
  sessionId: string,
  sessionTitle: string,
  entries: Array<{
    soldierId: string;
    exerciseId: string;
    inputValue: string;
    isExempt: boolean;
  }>
): OfflineScoreEntry[] {
  const existing = loadOfflineQueue();
  const byKey = new Map(existing.map((item) => [item.key, item]));
  const now = new Date().toISOString();

  for (const e of entries) {
    const key = `${sessionId}::${e.soldierId}::${e.exerciseId}`;
    byKey.set(key, {
      key,
      sessionId,
      sessionTitle,
      soldierId: e.soldierId,
      exerciseId: e.exerciseId,
      inputValue: e.inputValue,
      isExempt: e.isExempt,
      queuedAt: now,
    });
  }

  const next = Array.from(byKey.values());
  saveOfflineQueue(next);
  return next;
}

export function clearOfflineQueue(): OfflineScoreEntry[] {
  saveOfflineQueue([]);
  return [];
}

export async function flushOfflineQueue(
  saveBatchFn: (
    sessionId: string,
    entries: Array<{
      soldierId: string;
      exerciseId: string;
      inputValue: string;
      isExempt: boolean;
    }>
  ) => Promise<{savedCount: number}>
): Promise<{
  syncedCount: number;
  remaining: OfflineScoreEntry[];
  lockedMessages: string[];
}> {
  const current = loadOfflineQueue();
  if (current.length === 0) {
    return {syncedCount: 0, remaining: [], lockedMessages: []};
  }

  const bySession = new Map<string, OfflineScoreEntry[]>();
  for (const item of current) {
    const list = bySession.get(item.sessionId) || [];
    list.push(item);
    bySession.set(item.sessionId, list);
  }

  let syncedCount = 0;
  const remaining: OfflineScoreEntry[] = [];
  const lockedMessages: string[] = [];

  for (const [sessionId, items] of bySession.entries()) {
    try {
      const res = await saveBatchFn(
        sessionId,
        items.map((i) => ({
          soldierId: i.soldierId,
          exerciseId: i.exerciseId,
          inputValue: i.inputValue,
          isExempt: i.isExempt,
        }))
      );
      syncedCount += res.savedCount;
    } catch (err) {
      if (err instanceof ApiError && err.status === 423) {
        lockedMessages.push(
          `Đợt "${items[0]?.sessionTitle || sessionId}" đã bị Chỉ huy khóa biên bản — ${items.length} điểm tạm không thể ghi đè.`
        );
      } else if (err instanceof ApiError && err.status === 401) {
        // Keep queued until user logs in again
        remaining.push(...items);
      } else {
        // Network still unreachable or transient failure — keep in queue
        remaining.push(...items);
      }
    }
  }

  saveOfflineQueue(remaining);
  return {syncedCount, remaining, lockedMessages};
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (err instanceof ApiError) {
    return err.status === 0 || err.status >= 502;
  }
  if (err instanceof TypeError) return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('load failed') ||
      msg.includes('network')
    );
  }
  return false;
}
