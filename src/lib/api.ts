import type {AuthUser, BootstrapSnapshot, LanNetworkInfo} from '../shared/types.ts';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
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
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  authStatus: () => request<{needsSetup: boolean; unitName: string; parentUnitName: string}>('/api/auth/status'),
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
  bootstrap: () => request<BootstrapSnapshot>('/api/bootstrap'),
  lanInfo: () => request<LanNetworkInfo>('/api/lan-info'),

  createUnit: (payload: {name: string; code: string; type: 'company' | 'platoon'; parentId?: string | null; commanderName: string}) =>
    request<{id: string}>('/api/units', {method: 'POST', body: JSON.stringify(payload)}),
  updateUnit: (id: string, payload: {name: string; code: string; type: 'company' | 'platoon'; parentId?: string | null; commanderName: string}) =>
    request<{ok: boolean}>(`/api/units/${id}`, {method: 'PUT', body: JSON.stringify(payload)}),
  deleteUnit: (id: string) => request<{ok: boolean}>(`/api/units/${id}`, {method: 'DELETE'}),

  createSoldier: (payload: Record<string, unknown>) =>
    request<{id: string}>('/api/soldiers', {method: 'POST', body: JSON.stringify(payload)}),
  updateSoldier: (id: string, payload: Record<string, unknown>) =>
    request<{ok: boolean}>(`/api/soldiers/${id}`, {method: 'PUT', body: JSON.stringify(payload)}),
  deleteSoldier: (id: string) => request<{ok: boolean}>(`/api/soldiers/${id}`, {method: 'DELETE'}),

  createSession: (payload: Record<string, unknown>) =>
    request<{id: string}>('/api/sessions', {method: 'POST', body: JSON.stringify(payload)}),
  updateSession: (id: string, payload: Record<string, unknown>) =>
    request<{ok: boolean}>(`/api/sessions/${id}`, {method: 'PUT', body: JSON.stringify(payload)}),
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
