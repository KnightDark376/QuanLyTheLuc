import type {AuthUser, BootstrapSnapshot, BulkSoldierInput, LanNetworkInfo} from '../shared/types.ts';

const AUTH_TOKEN_STORAGE_KEY = 'tsqcb_auth_token';

function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

let memoryToken: string | null = typeof window !== 'undefined' ? readStoredToken() : null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private browsing restrictions
  }
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, {...options, headers});
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof (data as {error: unknown}).error === 'string'
        ? (data as {error: string}).error
        : `Lỗi máy chủ (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export const api = {
  authStatus: () =>
    request<{needsSetup: boolean; unitName: string; parentUnitName: string; buildId?: string}>('/api/auth/status', {
      cache: 'no-store',
    }),
  authMe: () => request<{user: AuthUser}>('/api/auth/me', {cache: 'no-store'}),
  setupCommander: (payload: {
    username: string;
    password: string;
    fullName: string;
    rank: string;
    unitName: string;
    parentUnitName: string;
    loadSampleData: boolean;
  }) => request<{token: string; user: AuthUser}>('/api/auth/setup', {method: 'POST', body: JSON.stringify(payload)}),
  login: (username: string, password: string) =>
    request<{token: string; user: AuthUser}>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({username, password}),
    }),
  logout: () => request<{ok: boolean}>('/api/auth/logout', {method: 'POST'}),
  bootstrap: () => request<BootstrapSnapshot>('/api/bootstrap', {cache: 'no-store'}),
  lanInfo: () => request<LanNetworkInfo>('/api/lan-info', {cache: 'no-store'}),

  createUnit: (payload: {name: string; code: string; type: 'company' | 'platoon'; parentId?: string | null; commanderName: string}) =>
    request<{id: string}>('/api/units', {method: 'POST', body: JSON.stringify(payload)}),
  updateUnit: (id: string, payload: {name: string; code: string; type: 'company' | 'platoon'; parentId?: string | null; commanderName: string}) =>
    request<{ok: boolean}>(`/api/units/${id}`, {method: 'PUT', body: JSON.stringify(payload)}),
  deleteUnit: (id: string) => request<{ok: boolean}>(`/api/units/${id}`, {method: 'DELETE'}),

  createSoldier: (payload: Record<string, unknown>) =>
    request<{id: string}>('/api/soldiers', {method: 'POST', body: JSON.stringify(payload)}),
  bulkCreateSoldiers: (soldiers: BulkSoldierInput[]) =>
    request<{
      ok: boolean;
      insertedCount: number;
      skippedCount: number;
      skipped: Array<{rowIndex: number; code: string; reason: string}>;
    }>('/api/soldiers/bulk', {method: 'POST', body: JSON.stringify({soldiers})}),
  updateSoldier: (id: string, payload: Record<string, unknown>) =>
    request<{ok: boolean}>(`/api/soldiers/${id}`, {method: 'PUT', body: JSON.stringify(payload)}),
  deleteSoldier: (id: string) => request<{ok: boolean}>(`/api/soldiers/${id}`, {method: 'DELETE'}),

  createSession: (payload: Record<string, unknown>) =>
    request<{id: string}>('/api/sessions', {method: 'POST', body: JSON.stringify(payload)}),
  updateSession: (id: string, payload: Record<string, unknown>) =>
    request<{ok: boolean}>(`/api/sessions/${id}`, {method: 'PUT', body: JSON.stringify(payload)}),
  setSessionLock: (id: string, locked: boolean) =>
    request<{ok: boolean; isLocked: boolean; lockedAt: string; lockedBy: string}>(`/api/sessions/${id}/lock`, {
      method: 'POST',
      body: JSON.stringify({locked}),
    }),
  deleteSession: (id: string) => request<{ok: boolean}>(`/api/sessions/${id}`, {method: 'DELETE'}),

  saveResultsBatch: (
    sessionId: string,
    entries: Array<{soldierId: string; exerciseId: string; inputValue?: string; isExempt?: boolean; note?: string}>
  ) => request<{ok: boolean; savedCount: number}>('/api/results/batch', {method: 'POST', body: JSON.stringify({sessionId, entries})}),

  createHealthLog: (payload: Record<string, unknown>) =>
    request<{id: string}>('/api/health-logs', {method: 'POST', body: JSON.stringify(payload)}),

  createExercise: (payload: Record<string, unknown>) =>
    request<{id: string}>('/api/exercises', {method: 'POST', body: JSON.stringify(payload)}),
  updateExercise: (id: string, payload: Record<string, unknown>) =>
    request<{ok: boolean}>(`/api/exercises/${id}`, {method: 'PUT', body: JSON.stringify(payload)}),
  createStandardSet: (payload: {
    name: string;
    description?: string;
    cloneFromSetId?: string;
    isDefault?: boolean;
  }) => request<{id: string}>('/api/standard-sets', {method: 'POST', body: JSON.stringify(payload)}),
  updateStandardSet: (
    id: string,
    payload: {name: string; description?: string; isDefault?: boolean}
  ) => request<{ok: boolean}>(`/api/standard-sets/${id}`, {method: 'PUT', body: JSON.stringify(payload)}),
  deleteStandardSet: (id: string) =>
    request<{ok: boolean}>(`/api/standard-sets/${id}`, {method: 'DELETE'}),
  updateStandard: (payload: Record<string, unknown>) =>
    request<{ok: boolean}>('/api/standards', {method: 'PUT', body: JSON.stringify(payload)}),

  createUser: (payload: Record<string, unknown>) =>
    request<{id: string}>('/api/users', {method: 'POST', body: JSON.stringify(payload)}),
  deleteUser: (id: string) => request<{ok: boolean}>(`/api/users/${id}`, {method: 'DELETE'}),

  updateSettings: (payload: Record<string, unknown>) =>
    request('/api/settings', {method: 'PUT', body: JSON.stringify(payload)}),
  seedSample: () => request<{ok: boolean}>('/api/admin/seed-sample', {method: 'POST'}),
  exportBackup: async () => {
    const headers = new Headers();
    if (memoryToken) headers.set('Authorization', `Bearer ${memoryToken}`);
    const res = await fetch('/api/backup/export', {headers});
    if (!res.ok) throw new Error('Không thể xuất tệp sao lưu.');
    return res.blob();
  },
  restoreBackup: (payload: Record<string, unknown>) =>
    request<{ok: boolean}>('/api/backup/restore', {method: 'POST', body: JSON.stringify(payload)}),

  releaseFiles: () =>
    request<{
      files: Array<{
        name: string;
        downloadName?: string;
        label: string;
        category: 'exe' | 'pdf' | 'doc';
        sizeBytes: number;
        sha256: string;
        updatedAt?: string;
        buildId?: string;
      }>;
      buildId?: string | null;
      builtAt?: string | null;
    }>(`/api/release/files?_t=${Date.now()}`, {cache: 'no-store'}),
  downloadReleaseChunk: async (
    filename: string,
    start: number,
    end: number,
    cacheKey?: string
  ): Promise<ArrayBuffer> => {
    const headers = new Headers();
    if (memoryToken) headers.set('Authorization', `Bearer ${memoryToken}`);
    const vParam = cacheKey ? `&v=${encodeURIComponent(cacheKey)}` : `&_t=${Date.now()}`;
    const res = await fetch(
      `/api/release/chunk/${encodeURIComponent(filename)}?start=${start}&end=${end}${vParam}`,
      {headers, cache: 'no-store'}
    );
    if (!res.ok) {
      throw new Error(`Không thể tải phân đoạn tệp (${res.status}).`);
    }
    return res.arrayBuffer();
  },
  createReleaseDownloadUrl: (filename: string) =>
    request<{token: string; url: string}>('/api/release/download-token', {
      method: 'POST',
      body: JSON.stringify({filename}),
    }),
};
