import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import express, {type NextFunction, type Request, type Response} from 'express';
import {WebSocketServer, WebSocket} from 'ws';
import {
  DB_PATH,
  db,
  exportFullBackup,
  generateId,
  getAllExercises,
  getAllSoldiers,
  getAllStandards,
  getAllUsersSafe,
  getBootstrapSnapshot,
  getDefaultStandardSetId,
  getSettings,
  hasCommanderAccount,
  hashPassword,
  initDatabase,
  recalculateGradesForExercise,
  recalculateGradesForSession,
  restoreFromBackup,
  seedSampleBattalionData,
  updateSettings,
  verifyPassword,
} from './server/db.ts';
import {
  evaluateExerciseGrade,
  findStandard,
  formatMeasurementValue,
  getAgeGroup,
  parseMeasurementInput,
} from './src/shared/scoring.ts';
import type {
  AuthUser,
  ConnectedClientInfo,
  Exercise,
  LanNetworkInfo,
  SyncEventMessage,
  UserRole,
} from './src/shared/types.ts';

dotenv.config();
initDatabase();

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface SessionRecord {
  userId: string;
  expiresAt: number;
}

const activeSessions = new Map<string, SessionRecord>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function createSessionToken(userId: string): string {
  const raw = crypto.randomBytes(32).toString('hex');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(raw).digest('hex').slice(0, 16);
  const token = `${raw}.${sig}`;
  activeSessions.set(token, {userId, expiresAt: Date.now() + SESSION_TTL_MS});
  return token;
}

function resolveUserFromToken(token: string | undefined): AuthUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [raw, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(raw).digest('hex').slice(0, 16);
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const session = activeSessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    activeSessions.delete(token);
    return null;
  }
  const row = db
    .prepare('SELECT id, username, full_name, rank, role, company_id, created_at FROM users WHERE id = ?')
    .get(session.userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    username: String(row.username),
    fullName: String(row.full_name),
    rank: String(row.rank || ''),
    role: row.role as UserRole,
    companyId: row.company_id ? String(row.company_id) : null,
    createdAt: String(row.created_at),
  };
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  authToken?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const user = resolveUserFromToken(token);
  if (!user) {
    res.status(401).json({error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'});
    return;
  }
  req.user = user;
  req.authToken = token;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({error: 'Bạn không có quyền thực hiện thao tác này.'});
      return;
    }
    next();
  };
}

function isVirtualAdapterName(name: string): boolean {
  return /(vethernet|wsl|docker|virtualbox|vmware|hyper-v|loopback|tailscale|zerotier|hamachi|tun|tap|br-|veth)/i.test(
    name
  );
}

function isWifiOrPrimaryAdapterName(name: string): boolean {
  return /(wi-fi|wifi|wlan|wireless|airport|en0|wlp)/i.test(name);
}

function scoreLanCandidate(name: string, address: string): number {
  const virtual = isVirtualAdapterName(name);
  const wifi = isWifiOrPrimaryAdapterName(name);
  const is192 = address.startsWith('192.168.');
  const is10 = address.startsWith('10.');
  const is172 = /^172\.(1[6-9]|2\d|3[0-1])\./.test(address);

  let score = 50;
  if (wifi) score -= 25;
  if (is192) score -= 20;
  else if (is10) score -= 12;
  else if (is172) score -= 4;
  if (virtual) score += 60;
  return score;
}

function getLocalLanUrls(): string[] {
  const nets = os.networkInterfaces();
  const candidates: Array<{url: string; score: number}> = [];
  const seen = new Set<string>();

  for (const name of Object.keys(nets)) {
    const entries = nets[name] || [];
    for (const net of entries) {
      if (net.family !== 'IPv4' || net.internal) continue;
      // Skip APIPA link-local addresses (169.254.x.x) which are unreachable over Wi-Fi
      if (net.address.startsWith('169.254.')) continue;
      const url = `http://${net.address}:${PORT}`;
      if (seen.has(url)) continue;
      seen.add(url);
      candidates.push({url, score: scoreLanCandidate(name, net.address)});
    }
  }

  candidates.sort((a, b) => a.score - b.score || a.url.localeCompare(b.url));
  const urls = candidates.map((c) => c.url);
  if (urls.length === 0) {
    urls.push(`http://localhost:${PORT}`);
  }
  return urls;
}

const app = express();
app.use(express.json({limit: '10mb'}));

const server = http.createServer(app);
const wss = new WebSocketServer({noServer: true});

interface TrackedWsClient {
  ws: WebSocket;
  info: ConnectedClientInfo | null;
  ip: string;
  isAlive: boolean;
}

const wsClients = new Set<TrackedWsClient>();

function getConnectedClientList(): ConnectedClientInfo[] {
  const list: ConnectedClientInfo[] = [];
  for (const client of wsClients) {
    if (client.ws.readyState === WebSocket.OPEN && client.info) {
      list.push(client.info);
    }
  }
  return list;
}

function broadcastEvent(message: SyncEventMessage): void {
  const payload = JSON.stringify(message);
  for (const client of wsClients) {
    if (client.ws.readyState === WebSocket.OPEN && client.info) {
      client.ws.send(payload);
    }
  }
}

function broadcastPresence(): void {
  broadcastEvent({
    type: 'presence:update',
    timestamp: new Date().toISOString(),
    activeClients: getConnectedClientList(),
  });
}

// 25s WebSocket Heartbeat to automatically prune sleeping/disconnected mobile clients (iOS Safari background sleep)
const wsHeartbeatTimer = setInterval(() => {
  let pruned = false;
  for (const client of wsClients) {
    if (!client.isAlive) {
      wsClients.delete(client);
      try {
        client.ws.terminate();
      } catch {
        // Ignore already-closed sockets
      }
      if (client.info) pruned = true;
      continue;
    }
    client.isAlive = false;
    try {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.ping();
      }
    } catch {
      // Next cycle will clean up if broken
    }
  }
  if (pruned) {
    broadcastPresence();
  }
}, 25_000);
wsHeartbeatTimer.unref();

server.on('upgrade', (request, socket, head) => {
  const url = request.url || '';
  if (url === '/ws' || url.startsWith('/ws?')) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

wss.on('connection', (ws, req) => {
  const rawIp = (req.socket.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '');
  const tracked: TrackedWsClient = {ws, info: null, ip: rawIp, isAlive: true};
  wsClients.add(tracked);

  ws.on('pong', () => {
    tracked.isAlive = true;
  });

  ws.on('message', (data) => {
    tracked.isAlive = true;
    try {
      const msg = JSON.parse(data.toString()) as {type?: string; token?: string};
      if (msg.type === 'ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({type: 'pong', timestamp: new Date().toISOString()}));
        }
        return;
      }
      if (msg.type === 'auth' && typeof msg.token === 'string') {
        const user = resolveUserFromToken(msg.token);
        if (!user) {
          ws.close(4001, 'Unauthorized');
          return;
        }
        tracked.info = {
          id: generateId('cli'),
          fullName: user.rank ? `${user.rank} ${user.fullName}` : user.fullName,
          role: user.role,
          ip: rawIp,
          connectedAt: new Date().toISOString(),
        };
        broadcastPresence();
      }
    } catch {
      // Ignore malformed client messages
    }
  });

  ws.on('close', () => {
    const hadInfo = Boolean(tracked.info);
    wsClients.delete(tracked);
    if (hadInfo) {
      broadcastPresence();
    }
  });

  ws.on('error', () => {
    const hadInfo = Boolean(tracked.info);
    wsClients.delete(tracked);
    if (hadInfo) {
      broadcastPresence();
    }
  });
});

// ==================== AUTH ROUTES ====================

app.get('/api/auth/status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (process.env.QUANLUC_STANDALONE === '1') {
    res.setHeader('Clear-Site-Data', '"cache"');
  }
  const settings = getSettings();
  res.json({
    needsSetup: !hasCommanderAccount(),
    unitName: settings.unitName,
    parentUnitName: settings.parentUnitName,
    buildId: process.env.QUANLUC_BUILD_ID || 'dev',
  });
});

app.post('/api/auth/setup', (req, res) => {
  if (hasCommanderAccount()) {
    res.status(409).json({error: 'Hệ thống đã được thiết lập tài khoản Chỉ huy.'});
    return;
  }

  const {username, password, fullName, rank, unitName, parentUnitName, loadSampleData} = req.body as Record<string, unknown>;
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '');
  const cleanName = String(fullName || '').trim();
  const cleanRank = String(rank || 'Thiếu tá').trim();

  if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUser)) {
    res.status(400).json({error: 'Tên đăng nhập gồm 3–32 ký tự chữ thường, số hoặc dấu gạch dưới.'});
    return;
  }
  if (cleanPass.length < 6) {
    res.status(400).json({error: 'Mật khẩu tối thiểu 6 ký tự để bảo vệ dữ liệu đơn vị.'});
    return;
  }
  if (cleanName.length < 2) {
    res.status(400).json({error: 'Vui lòng nhập họ và tên Chỉ huy.'});
    return;
  }

  if (typeof unitName === 'string' && unitName.trim()) {
    updateSettings({
      unitName: unitName.trim(),
      parentUnitName: typeof parentUnitName === 'string' && parentUnitName.trim() ? parentUnitName.trim() : undefined,
    });
  }

  const userId = generateId('usr');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, username, password_hash, full_name, rank, role, company_id, created_at)
    VALUES (?, ?, ?, ?, ?, 'commander', NULL, ?)
  `).run(userId, cleanUser, hashPassword(cleanPass), cleanName, cleanRank, now);

  if (loadSampleData) {
    seedSampleBattalionData(`${cleanRank} ${cleanName}`.trim());
  }

  const token = createSessionToken(userId);
  const user = resolveUserFromToken(token);
  res.status(201).json({token, user});
});

app.post('/api/auth/login', (req, res) => {
  const {username, password} = req.body as Record<string, unknown>;
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '');

  if (!cleanUser || !cleanPass) {
    res.status(400).json({error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.'});
    return;
  }

  const row = db
    .prepare('SELECT id, username, password_hash, full_name, rank, role, company_id, created_at FROM users WHERE username = ?')
    .get(cleanUser) as Record<string, unknown> | undefined;

  if (!row || !verifyPassword(cleanPass, String(row.password_hash))) {
    res.status(401).json({error: 'Tên đăng nhập hoặc mật khẩu không chính xác.'});
    return;
  }

  const token = createSessionToken(String(row.id));
  const user: AuthUser = {
    id: String(row.id),
    username: String(row.username),
    fullName: String(row.full_name),
    rank: String(row.rank || ''),
    role: row.role as UserRole,
    companyId: row.company_id ? String(row.company_id) : null,
    createdAt: String(row.created_at),
  };

  res.json({token, user});
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authToken) {
    activeSessions.delete(req.authToken);
  }
  res.json({ok: true});
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({user: req.user});
});

// ==================== BOOTSTRAP & LAN INFO ====================

app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const includeUsers = req.user?.role === 'commander';
  res.json(getBootstrapSnapshot(includeUsers));
});

app.get('/api/lan-info', requireAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }
  const info: LanNetworkInfo = {
    port: PORT,
    hostname: os.hostname(),
    lanUrls: getLocalLanUrls(),
    activeClients: getConnectedClientList(),
    dbPath: DB_PATH,
    dbSizeBytes,
  };
  res.json(info);
});

// ==================== UNITS (COMPANIES & PLATOONS) ====================

app.post('/api/units', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const {name, code, type, parentId, commanderName} = req.body as Record<string, unknown>;
  const cleanName = String(name || '').trim();
  const cleanCode = String(code || '').trim().toUpperCase();
  const unitType = type === 'platoon' ? 'platoon' : 'company';

  if (!cleanName || !cleanCode) {
    res.status(400).json({error: 'Tên đơn vị và mã đơn vị không được để trống.'});
    return;
  }
  if (unitType === 'platoon' && !parentId) {
    res.status(400).json({error: 'Trung đội phải thuộc về một Đại đội.'});
    return;
  }

  const id = generateId(unitType === 'company' ? 'u_c' : 'u_b');
  db.prepare('INSERT INTO units (id, name, code, type, parent_id, commander_name) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    cleanName,
    cleanCode,
    unitType,
    unitType === 'platoon' ? String(parentId) : null,
    String(commanderName || '').trim()
  );

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'units',
    actorName: req.user!.fullName,
    summary: `Thêm đơn vị ${cleanName}`,
    timestamp: new Date().toISOString(),
  });
  res.status(201).json({id});
});

app.put('/api/units/:id', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const unitId = String(req.params.id);
  const existing = db.prepare('SELECT id, type FROM units WHERE id = ?').get(unitId) as
    | {id: string; type: 'company' | 'platoon'}
    | undefined;
  if (!existing) {
    res.status(404).json({error: 'Không tìm thấy đơn vị cần chỉnh sửa.'});
    return;
  }

  const {name, code, type, parentId, commanderName} = req.body as Record<string, unknown>;
  const cleanName = String(name || '').trim();
  const cleanCode = String(code || '').trim().toUpperCase();
  const unitType = type === 'platoon' ? 'platoon' : 'company';
  const cleanParentId = unitType === 'platoon' && parentId ? String(parentId).trim() : null;

  if (!cleanName || !cleanCode) {
    res.status(400).json({error: 'Tên đơn vị và mã đơn vị không được để trống.'});
    return;
  }
  if (unitType === 'platoon') {
    if (existing.type === 'company') {
      const childCount = db
        .prepare('SELECT COUNT(*) as cnt FROM units WHERE parent_id = ?')
        .get(unitId) as {cnt: number};
      if (childCount.cnt > 0) {
        res.status(400).json({error: 'Không thể đổi cấp Đại đội đang có Trung đội trực thuộc.'});
        return;
      }
    }
    if (!cleanParentId || cleanParentId === unitId) {
      res.status(400).json({error: 'Trung đội phải thuộc về một Đại đội hợp lệ.'});
      return;
    }
    const parentRow = db
      .prepare("SELECT id FROM units WHERE id = ? AND type = 'company'")
      .get(cleanParentId);
    if (!parentRow) {
      res.status(400).json({error: 'Đại đội trực thuộc không tồn tại.'});
      return;
    }
  }

  db.prepare(
    'UPDATE units SET name = ?, code = ?, type = ?, parent_id = ?, commander_name = ? WHERE id = ?'
  ).run(cleanName, cleanCode, unitType, cleanParentId, String(commanderName || '').trim(), unitId);

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'units',
    actorName: req.user!.fullName,
    summary: `Cập nhật thông tin đơn vị ${cleanName}`,
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

app.delete('/api/units/:id', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const unitId = String(req.params.id);
  const soldierCount = db
    .prepare('SELECT COUNT(*) as cnt FROM soldiers WHERE active = 1 AND (company_id = ? OR platoon_id = ?)')
    .get(unitId, unitId) as {cnt: number};
  if (soldierCount.cnt > 0) {
    res.status(400).json({error: 'Không thể xóa đơn vị đang còn quân nhân biên chế.'});
    return;
  }
  db.prepare('DELETE FROM units WHERE id = ?').run(unitId);
  broadcastEvent({
    type: 'sync:refresh',
    entity: 'units',
    actorName: req.user!.fullName,
    summary: 'Cập nhật cơ cấu đơn vị',
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

// ==================== SOLDIERS ====================

app.post('/api/soldiers', requireAuth, requireRoles('commander', 'officer'), (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const code = String(b.code || '').trim().toUpperCase();
  const fullName = String(b.fullName || '').trim();
  const rank = String(b.rank || '').trim();
  const position = String(b.position || '').trim();
  const rawBirthDate = typeof b.birthDate === 'string' ? b.birthDate.trim() : '';
  const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(rawBirthDate) ? rawBirthDate : '';
  const birthYear = birthDate ? Number(birthDate.slice(0, 4)) : Number(b.birthYear);
  const gender = b.gender === 'nu' ? 'nu' : 'nam';
  const companyId = String(b.companyId || '').trim();
  const platoonId = b.platoonId ? String(b.platoonId).trim() : null;
  const heightCm = b.heightCm !== null && b.heightCm !== '' && b.heightCm !== undefined ? Number(b.heightCm) : null;
  const weightKg = b.weightKg !== null && b.weightKg !== '' && b.weightKg !== undefined ? Number(b.weightKg) : null;
  const healthCategory = ['loai_1', 'loai_2', 'loai_3', 'tam_mien'].includes(String(b.healthCategory))
    ? String(b.healthCategory)
    : 'loai_1';
  const exemptExerciseIds = Array.isArray(b.exemptExerciseIds) ? b.exemptExerciseIds.map(String) : [];
  const healthNote = String(b.healthNote || '').trim();

  if (req.user!.role === 'officer' && req.user!.companyId && req.user!.companyId !== companyId) {
    res.status(403).json({error: 'Cán bộ chỉ được quản lý quân nhân thuộc Đại đội được phân công.'});
    return;
  }

  if (!code || !fullName || !rank || !companyId || Number.isNaN(birthYear) || birthYear < 1960 || birthYear > 2012) {
    res.status(400).json({error: 'Thông tin quân nhân chưa đầy đủ hoặc ngày sinh không hợp lệ.'});
    return;
  }

  const now = new Date().toISOString();
  const id = generateId('sol');
  try {
    db.prepare(`
      INSERT INTO soldiers (
        id, code, full_name, rank, position, birth_year, birth_date, gender,
        company_id, platoon_id, height_cm, weight_kg,
        health_category, exempt_exercise_ids, health_note, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id, code, fullName, rank, position, birthYear, birthDate, gender,
      companyId, platoonId, heightCm, weightKg,
      healthCategory, JSON.stringify(exemptExerciseIds), healthNote, now, now
    );
  } catch (err) {
    res.status(400).json({error: 'Mã quân nhân đã tồn tại hoặc đơn vị không hợp lệ.'});
    return;
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'soldiers',
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    summary: `Thêm hồ sơ ${rank} ${fullName}`,
    timestamp: now,
  });
  res.status(201).json({id});
});

app.post('/api/soldiers/bulk', requireAuth, requireRoles('commander', 'officer'), (req: AuthedRequest, res) => {
  const {soldiers} = req.body as {soldiers?: Array<Record<string, unknown>>};
  if (!Array.isArray(soldiers) || soldiers.length === 0) {
    res.status(400).json({error: 'Danh sách quân nhân nhập vào trống hoặc không hợp lệ.'});
    return;
  }
  if (soldiers.length > 500) {
    res.status(400).json({error: 'Mỗi lần nhập tối đa 500 quân nhân để bảo đảm hiệu năng.'});
    return;
  }

  const validUnits = new Map(
    (db.prepare('SELECT id, type, parent_id FROM units').all() as Array<{id: string; type: string; parent_id: string | null}>).map(
      (u) => [u.id, u]
    )
  );
  const existingCodes = new Set(
    (db.prepare('SELECT UPPER(code) as code FROM soldiers').all() as Array<{code: string}>).map((r) => r.code)
  );

  const now = new Date().toISOString();
  const seenBatchCodes = new Set<string>();
  const prepared: Array<{
    id: string;
    code: string;
    fullName: string;
    rank: string;
    position: string;
    birthYear: number;
    birthDate: string;
    gender: string;
    companyId: string;
    platoonId: string | null;
    heightCm: number | null;
    weightKg: number | null;
    healthCategory: string;
    healthNote: string;
  }> = [];
  const skipped: Array<{rowIndex: number; code: string; reason: string}> = [];

  for (let i = 0; i < soldiers.length; i++) {
    const b = soldiers[i] || {};
    const code = String(b.code || '').trim().toUpperCase().slice(0, 40);
    const fullName = String(b.fullName || '').trim().slice(0, 120);
    const rank = String(b.rank || 'Binh nhất').trim().slice(0, 60) || 'Binh nhất';
    const position = String(b.position || 'Chiến sĩ').trim().slice(0, 80);
    const rawBirthDate = typeof b.birthDate === 'string' ? b.birthDate.trim() : '';
    const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(rawBirthDate) ? rawBirthDate : '';
    const birthYear = birthDate ? Number(birthDate.slice(0, 4)) : Number(b.birthYear);
    const gender = b.gender === 'nu' ? 'nu' : 'nam';
    const companyId = String(b.companyId || '').trim();
    const rawPlatoonId = b.platoonId ? String(b.platoonId).trim() : null;
    const heightCm =
      b.heightCm !== null && b.heightCm !== '' && b.heightCm !== undefined && Number.isFinite(Number(b.heightCm))
        ? Number(b.heightCm)
        : null;
    const weightKg =
      b.weightKg !== null && b.weightKg !== '' && b.weightKg !== undefined && Number.isFinite(Number(b.weightKg))
        ? Number(b.weightKg)
        : null;
    const healthCategory = ['loai_1', 'loai_2', 'loai_3', 'tam_mien'].includes(String(b.healthCategory))
      ? String(b.healthCategory)
      : 'loai_1';
    const healthNote = String(b.healthNote || '').trim().slice(0, 240);

    if (!code || !fullName || Number.isNaN(birthYear) || birthYear < 1960 || birthYear > 2012) {
      skipped.push({rowIndex: i + 1, code: code || `(dòng ${i + 1})`, reason: 'Thiếu mã QN, họ tên hoặc năm sinh không hợp lệ.'});
      continue;
    }

    const compUnit = validUnits.get(companyId);
    if (!compUnit || compUnit.type !== 'company') {
      skipped.push({rowIndex: i + 1, code, reason: 'Không tìm thấy Đại đội hợp lệ.'});
      continue;
    }

    if (req.user!.role === 'officer' && req.user!.companyId && req.user!.companyId !== companyId) {
      skipped.push({rowIndex: i + 1, code, reason: 'Ngoài phạm vi Đại đội được phân công.'});
      continue;
    }

    let platoonId: string | null = null;
    if (rawPlatoonId) {
      const pUnit = validUnits.get(rawPlatoonId);
      if (pUnit && pUnit.type === 'platoon' && pUnit.parent_id === companyId) {
        platoonId = rawPlatoonId;
      }
    }

    if (existingCodes.has(code) || seenBatchCodes.has(code)) {
      skipped.push({rowIndex: i + 1, code, reason: 'Trùng mã quân nhân.'});
      continue;
    }

    seenBatchCodes.add(code);
    prepared.push({
      id: generateId('sol'),
      code,
      fullName,
      rank,
      position,
      birthYear,
      birthDate,
      gender,
      companyId,
      platoonId,
      heightCm,
      weightKg,
      healthCategory,
      healthNote,
    });
  }

  if (prepared.length === 0) {
    res.status(400).json({
      error: 'Không có dòng quân nhân hợp lệ nào để nhập.',
      insertedCount: 0,
      skipped,
    });
    return;
  }

  const insertStmt = db.prepare(`
    INSERT INTO soldiers (
      id, code, full_name, rank, position, birth_year, birth_date, gender,
      company_id, platoon_id, height_cm, weight_kg,
      health_category, exempt_exercise_ids, health_note, active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, 1, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    for (const s of prepared) {
      insertStmt.run(
        s.id,
        s.code,
        s.fullName,
        s.rank,
        s.position,
        s.birthYear,
        s.birthDate,
        s.gender,
        s.companyId,
        s.platoonId,
        s.heightCm,
        s.weightKg,
        s.healthCategory,
        s.healthNote,
        now,
        now
      );
    }
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({error: 'Lỗi khi lưu danh sách quân nhân vào cơ sở dữ liệu.'});
    return;
  }

  const actorLabel = req.user!.rank ? `${req.user!.rank} ${req.user!.fullName}` : req.user!.fullName;
  broadcastEvent({
    type: 'sync:refresh',
    entity: 'soldiers',
    actorId: req.user!.id,
    actorName: actorLabel,
    summary: `Nhập hàng loạt ${prepared.length} quân nhân từ bảng tính`,
    timestamp: now,
  });

  res.status(201).json({
    ok: true,
    insertedCount: prepared.length,
    skippedCount: skipped.length,
    skipped,
  });
});

app.put('/api/soldiers/:id', requireAuth, requireRoles('commander', 'officer'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT company_id FROM soldiers WHERE id = ? AND active = 1').get(id) as {company_id: string} | undefined;
  if (!existing) {
    res.status(404).json({error: 'Không tìm thấy hồ sơ quân nhân.'});
    return;
  }

  const b = req.body as Record<string, unknown>;
  const companyId = String(b.companyId || existing.company_id).trim();
  if (
    req.user!.role === 'officer' &&
    req.user!.companyId &&
    (req.user!.companyId !== existing.company_id || req.user!.companyId !== companyId)
  ) {
    res.status(403).json({error: 'Cán bộ chỉ được chỉnh sửa quân nhân thuộc Đại đội được phân công.'});
    return;
  }

  const code = String(b.code || '').trim().toUpperCase();
  const fullName = String(b.fullName || '').trim();
  const rank = String(b.rank || '').trim();
  const position = String(b.position || '').trim();
  const rawBirthDate = typeof b.birthDate === 'string' ? b.birthDate.trim() : '';
  const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(rawBirthDate) ? rawBirthDate : '';
  const birthYear = birthDate ? Number(birthDate.slice(0, 4)) : Number(b.birthYear);
  const gender = b.gender === 'nu' ? 'nu' : 'nam';
  const platoonId = b.platoonId ? String(b.platoonId).trim() : null;
  const heightCm = b.heightCm !== null && b.heightCm !== '' && b.heightCm !== undefined ? Number(b.heightCm) : null;
  const weightKg = b.weightKg !== null && b.weightKg !== '' && b.weightKg !== undefined ? Number(b.weightKg) : null;
  const healthCategory = ['loai_1', 'loai_2', 'loai_3', 'tam_mien'].includes(String(b.healthCategory))
    ? String(b.healthCategory)
    : 'loai_1';
  const exemptExerciseIds = Array.isArray(b.exemptExerciseIds) ? b.exemptExerciseIds.map(String) : [];
  const healthNote = String(b.healthNote || '').trim();

  if (!code || !fullName || !rank || Number.isNaN(birthYear) || birthYear < 1960 || birthYear > 2012) {
    res.status(400).json({error: 'Thông tin cập nhật không hợp lệ.'});
    return;
  }

  const now = new Date().toISOString();
  try {
    db.prepare(`
      UPDATE soldiers SET
        code = ?, full_name = ?, rank = ?, position = ?, birth_year = ?, birth_date = ?, gender = ?,
        company_id = ?, platoon_id = ?, height_cm = ?, weight_kg = ?,
        health_category = ?, exempt_exercise_ids = ?, health_note = ?, updated_at = ?
      WHERE id = ?
    `).run(
      code, fullName, rank, position, birthYear, birthDate, gender,
      companyId, platoonId, heightCm, weightKg,
      healthCategory, JSON.stringify(exemptExerciseIds), healthNote, now, id
    );
  } catch {
    res.status(400).json({error: 'Mã quân nhân bị trùng lặp.'});
    return;
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'soldiers',
    actorName: req.user!.fullName,
    summary: `Cập nhật hồ sơ ${rank} ${fullName}`,
    timestamp: now,
  });
  res.json({ok: true});
});

app.delete('/api/soldiers/:id', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  db.prepare('UPDATE soldiers SET active = 0, updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  broadcastEvent({
    type: 'sync:refresh',
    entity: 'soldiers',
    actorName: req.user!.fullName,
    summary: 'Xóa hồ sơ quân nhân khỏi biên chế hiện tại',
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

// ==================== SESSIONS ====================

app.post('/api/sessions', requireAuth, requireRoles('commander', 'officer'), (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const title = String(b.title || '').trim();
  const sessionType = ['dinh_ky', 'dot_xuat', 'tong_kiem_tra'].includes(String(b.sessionType))
    ? String(b.sessionType)
    : 'dinh_ky';
  const date = String(b.date || '').trim();
  const location = String(b.location || '').trim();
  const status = ['scheduled', 'active', 'completed'].includes(String(b.status))
    ? String(b.status)
    : 'scheduled';
  const unitScope = String(b.unitScope || 'all');
  const requestedSetId = typeof b.standardSetId === 'string' ? b.standardSetId.trim() : '';
  const validSet = requestedSetId
    ? (db.prepare('SELECT id FROM standard_sets WHERE id = ?').get(requestedSetId) as {id: string} | undefined)
    : undefined;
  const standardSetId = validSet ? validSet.id : getDefaultStandardSetId();
  const notes = String(b.notes || '').trim();

  if (!title || !date) {
    res.status(400).json({error: 'Vui lòng nhập tên đợt kiểm tra và ngày tổ chức.'});
    return;
  }

  const id = generateId('ses');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO sessions (id, title, session_type, date, location, status, unit_scope, standard_set_id, notes, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, title, sessionType, date, location, status, unitScope, standardSetId, notes, req.user!.fullName, now);

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'sessions',
    actorName: req.user!.fullName,
    summary: `Tạo đợt kiểm tra: ${title}`,
    timestamp: now,
  });
  res.status(201).json({id});
});

app.put('/api/sessions/:id', requireAuth, requireRoles('commander', 'officer'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT standard_set_id, is_locked FROM sessions WHERE id = ?').get(id) as
    | {standard_set_id: string; is_locked: number}
    | undefined;
  if (!existing) {
    res.status(404).json({error: 'Không tìm thấy đợt kiểm tra.'});
    return;
  }
  if (Number(existing.is_locked || 0) === 1) {
    res.status(423).json({error: 'Biên bản đợt kiểm tra đã được Chỉ huy khóa. Cần mở khóa trước khi chỉnh sửa.'});
    return;
  }

  const b = req.body as Record<string, unknown>;
  const title = String(b.title || '').trim();
  const sessionType = ['dinh_ky', 'dot_xuat', 'tong_kiem_tra'].includes(String(b.sessionType))
    ? String(b.sessionType)
    : 'dinh_ky';
  const date = String(b.date || '').trim();
  const location = String(b.location || '').trim();
  const status = ['scheduled', 'active', 'completed'].includes(String(b.status))
    ? String(b.status)
    : 'scheduled';
  const unitScope = String(b.unitScope || 'all');
  const requestedSetId = typeof b.standardSetId === 'string' ? b.standardSetId.trim() : existing.standard_set_id;
  const validSet = requestedSetId
    ? (db.prepare('SELECT id FROM standard_sets WHERE id = ?').get(requestedSetId) as {id: string} | undefined)
    : undefined;
  const standardSetId = validSet ? validSet.id : existing.standard_set_id || getDefaultStandardSetId();
  const notes = String(b.notes || '').trim();

  if (!title || !date) {
    res.status(400).json({error: 'Tên đợt kiểm tra và ngày không được trống.'});
    return;
  }

  db.prepare(`
    UPDATE sessions SET title = ?, session_type = ?, date = ?, location = ?, status = ?, unit_scope = ?, standard_set_id = ?, notes = ?
    WHERE id = ?
  `).run(title, sessionType, date, location, status, unitScope, standardSetId, notes, id);

  if (standardSetId !== existing.standard_set_id) {
    recalculateGradesForSession(id);
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'sessions',
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    summary: `Cập nhật đợt kiểm tra: ${title}`,
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

app.post('/api/sessions/:id/lock', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT id, title, status FROM sessions WHERE id = ?').get(id) as
    | {id: string; title: string; status: string}
    | undefined;
  if (!existing) {
    res.status(404).json({error: 'Không tìm thấy đợt kiểm tra.'});
    return;
  }

  const locked = Boolean((req.body as Record<string, unknown>)?.locked);
  const now = new Date().toISOString();
  const actorLabel = req.user!.rank ? `${req.user!.rank} ${req.user!.fullName}` : req.user!.fullName;

  if (locked) {
    // Locking also marks the session as completed so records are sealed cleanly
    db.prepare(
      'UPDATE sessions SET is_locked = 1, locked_at = ?, locked_by = ?, status = ? WHERE id = ?'
    ).run(now, actorLabel, 'completed', id);
  } else {
    db.prepare("UPDATE sessions SET is_locked = 0, locked_at = '', locked_by = '' WHERE id = ?").run(id);
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'sessions',
    actorId: req.user!.id,
    actorName: actorLabel,
    summary: locked
      ? `Đã khóa biên bản đợt "${existing.title}"`
      : `Đã mở khóa biên bản đợt "${existing.title}"`,
    timestamp: now,
  });

  res.json({ok: true, isLocked: locked, lockedAt: locked ? now : '', lockedBy: locked ? actorLabel : ''});
});

app.delete('/api/sessions/:id', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT is_locked FROM sessions WHERE id = ?').get(id) as
    | {is_locked: number}
    | undefined;
  if (existing && Number(existing.is_locked || 0) === 1) {
    res.status(423).json({error: 'Biên bản đợt kiểm tra đang khóa. Vui lòng mở khóa trước khi xóa.'});
    return;
  }
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  broadcastEvent({
    type: 'sync:refresh',
    entity: 'sessions',
    actorId: req.user!.id,
    actorName: req.user!.fullName,
    summary: 'Đã xóa một đợt kiểm tra',
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

// ==================== BATCH QUICK-SCORE RESULTS ====================

app.post('/api/results/batch', requireAuth, requireRoles('commander', 'officer'), (req: AuthedRequest, res) => {
  const {sessionId, entries} = req.body as {
    sessionId?: string;
    entries?: Array<{
      soldierId: string;
      exerciseId: string;
      inputValue?: string;
      isExempt?: boolean;
      note?: string;
    }>;
  };

  if (!sessionId || !Array.isArray(entries) || entries.length === 0) {
    res.status(400).json({error: 'Dữ liệu điểm cần lưu không hợp lệ.'});
    return;
  }

  const sessionRow = db
    .prepare('SELECT standard_set_id, is_locked, title FROM sessions WHERE id = ?')
    .get(sessionId) as {standard_set_id: string; is_locked: number; title: string} | undefined;
  if (!sessionRow) {
    res.status(404).json({error: 'Không tìm thấy đợt kiểm tra.'});
    return;
  }
  if (Number(sessionRow.is_locked || 0) === 1) {
    res.status(423).json({
      error: `Biên bản đợt "${sessionRow.title}" đã được Chỉ huy khóa, không thể ghi nhận thêm điểm.`,
    });
    return;
  }
  const sessionStandardSetId = sessionRow.standard_set_id || getDefaultStandardSetId();

  const soldiersMap = new Map(getAllSoldiers().map((s) => [s.id, s]));
  const exercisesMap = new Map(getAllExercises().map((e) => [e.id, e]));
  const standards = getAllStandards();

  const upsert = db.prepare(`
    INSERT INTO results (id, session_id, soldier_id, exercise_id, raw_value, display_value, grade, is_exempt, note, recorded_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_id, soldier_id, exercise_id) DO UPDATE SET
      raw_value = excluded.raw_value,
      display_value = excluded.display_value,
      grade = excluded.grade,
      is_exempt = excluded.is_exempt,
      note = excluded.note,
      recorded_by = excluded.recorded_by,
      updated_at = excluded.updated_at
  `);

  const now = new Date().toISOString();
  const actorLabel = req.user!.rank ? `${req.user!.rank} ${req.user!.fullName}` : req.user!.fullName;
  let savedCount = 0;

  db.exec('BEGIN');
  try {
    for (const entry of entries) {
      const soldier = soldiersMap.get(entry.soldierId);
      const exercise = exercisesMap.get(entry.exerciseId);
      if (!soldier || !exercise) continue;

      if (req.user!.role === 'officer' && req.user!.companyId && req.user!.companyId !== soldier.companyId) {
        continue;
      }

      const isExempt = Boolean(entry.isExempt);
      const inputStr = String(entry.inputValue ?? '').trim();
      const rawVal = isExempt ? null : parseMeasurementInput(inputStr, exercise.unit, exercise.unitLabel);
      const ageGroup = getAgeGroup(soldier.birthYear);
      const std = findStandard(standards, exercise.id, sessionStandardSetId);
      const grade = evaluateExerciseGrade(rawVal, exercise, std, isExempt, ageGroup);
      const displayVal = isExempt ? 'Miễn' : formatMeasurementValue(rawVal, exercise.unit);

      upsert.run(
        generateId('res'),
        sessionId,
        soldier.id,
        exercise.id,
        rawVal,
        displayVal,
        grade,
        isExempt ? 1 : 0,
        String(entry.note || '').trim(),
        actorLabel,
        now
      );
      savedCount++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({error: 'Không thể lưu kết quả kiểm tra.'});
    return;
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'results',
    actorId: req.user!.id,
    actorName: actorLabel,
    summary: `Cập nhật ${savedCount} kết quả kiểm tra thể lực`,
    timestamp: now,
  });

  res.json({ok: true, savedCount});
});

// ==================== HEALTH LOGS ====================

app.post('/api/health-logs', requireAuth, requireRoles('commander', 'officer'), (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const soldierId = String(b.soldierId || '').trim();
  const recordedDate = String(b.recordedDate || new Date().toISOString().slice(0, 10));
  const healthCategory = ['loai_1', 'loai_2', 'loai_3', 'tam_mien'].includes(String(b.healthCategory))
    ? String(b.healthCategory)
    : 'loai_1';
  const conditionTitle = String(b.conditionTitle || '').trim();
  const exemptExerciseIds = Array.isArray(b.exemptExerciseIds) ? b.exemptExerciseIds.map(String) : [];
  const expectedRecoveryDate = String(b.expectedRecoveryDate || '').trim();
  const notes = String(b.notes || '').trim();

  if (!soldierId || !conditionTitle) {
    res.status(400).json({error: 'Vui lòng chọn quân nhân và mô tả tình trạng sức khỏe.'});
    return;
  }

  const soldier = db.prepare('SELECT company_id, full_name FROM soldiers WHERE id = ? AND active = 1').get(soldierId) as {company_id: string; full_name: string} | undefined;
  if (!soldier) {
    res.status(404).json({error: 'Không tìm thấy quân nhân.'});
    return;
  }
  if (req.user!.role === 'officer' && req.user!.companyId && req.user!.companyId !== soldier.company_id) {
    res.status(403).json({error: 'Cán bộ chỉ được cập nhật sức khỏe cho quân nhân Đại đội mình.'});
    return;
  }

  const now = new Date().toISOString();
  const id = generateId('hl');
  const actorLabel = req.user!.rank ? `${req.user!.rank} ${req.user!.fullName}` : req.user!.fullName;

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO health_logs (id, soldier_id, recorded_date, health_category, condition_title, exempt_exercise_ids, expected_recovery_date, notes, recorded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, soldierId, recordedDate, healthCategory, conditionTitle,
      JSON.stringify(exemptExerciseIds), expectedRecoveryDate, notes, actorLabel, now
    );

    // Sync soldier's current health status & exemptions immediately
    db.prepare(`
      UPDATE soldiers SET health_category = ?, exempt_exercise_ids = ?, health_note = ?, updated_at = ?
      WHERE id = ?
    `).run(healthCategory, JSON.stringify(exemptExerciseIds), conditionTitle, now, soldierId);

    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({error: 'Không thể lưu nhật ký sức khỏe.'});
    return;
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'health',
    actorId: req.user!.id,
    actorName: actorLabel,
    summary: `Cập nhật sức khỏe cho ${soldier.full_name}`,
    timestamp: now,
  });
  res.status(201).json({id});
});

// ==================== EXERCISES & QĐNDVN STANDARDS ====================

app.post('/api/exercises', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const name = String(b.name || '').trim();
  const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  const category = String(b.category || 'Nội dung khác').trim() || 'Nội dung khác';
  const unit = ['giay', 'phut_giay', 'lan', 'met', 'dat_khong_dat'].includes(String(b.unit))
    ? (String(b.unit) as Exercise['unit'])
    : 'lan';
  const defaultUnitLabel =
    unit === 'giay' ? 'Giây' : unit === 'phut_giay' ? 'Phút' : unit === 'lan' ? 'Lần' : unit === 'met' ? 'Mét' : 'Đạt/K.Đạt';
  const unitLabel = String(b.unitLabel || defaultUnitLabel).trim() || defaultUnitLabel;
  const direction = ['lower_better', 'higher_better', 'pass_fail'].includes(String(b.direction))
    ? (String(b.direction) as Exercise['direction'])
    : unit === 'dat_khong_dat'
      ? 'pass_fail'
      : unit === 'giay' || unit === 'phut_giay'
        ? 'lower_better'
        : 'higher_better';
  const isMandatory = Boolean(b.isMandatory);
  const description = String(b.description || '').trim();
  const defaultGioi = Number(b.gioiThreshold ?? 10);
  const defaultKha = Number(b.khaThreshold ?? 8);
  const defaultDat = Number(b.datThreshold ?? 6);

  if (!name || !code || Number.isNaN(defaultGioi) || Number.isNaN(defaultKha) || Number.isNaN(defaultDat)) {
    res.status(400).json({error: 'Vui lòng nhập đầy đủ tên, mã bài kiểm tra và ngưỡng điểm hợp lệ.'});
    return;
  }

  const id = generateId('ex');
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM exercises').get() as {m: number}).m;

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO exercises (id, code, name, category, unit, unit_label, direction, is_mandatory, is_custom, description, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(id, code, name, category, unit, unitLabel, direction, isMandatory ? 1 : 0, description, maxOrder + 1);

    const insertStd = db.prepare(`
      INSERT INTO standards (id, standard_set_id, exercise_id, gender, age_group, gioi_threshold, kha_threshold, dat_threshold)
      VALUES (?, ?, ?, 'nam', 'under_36', ?, ?, ?)
    `);

    const allSets = db.prepare('SELECT id FROM standard_sets').all() as Array<{id: string}>;
    const setIds = allSets.length > 0 ? allSets.map((s) => s.id) : [getDefaultStandardSetId()];
    for (const setId of setIds) {
      insertStd.run(generateId('std'), setId, id, defaultGioi, defaultKha, defaultDat);
    }
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(400).json({error: 'Mã bài kiểm tra đã tồn tại.'});
    return;
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'standards',
    actorName: req.user!.fullName,
    summary: `Thêm bài kiểm tra mới: ${name}`,
    timestamp: new Date().toISOString(),
  });
  res.status(201).json({id});
});

app.put('/api/exercises/:id', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const b = req.body as Record<string, unknown>;
  const isMandatory = Boolean(b.isMandatory);
  const name = String(b.name || '').trim();
  const description = String(b.description || '').trim();
  if (!name) {
    res.status(400).json({error: 'Tên bài kiểm tra không được để trống.'});
    return;
  }
  db.prepare('UPDATE exercises SET name = ?, is_mandatory = ?, description = ? WHERE id = ?').run(
    name, isMandatory ? 1 : 0, description, id
  );
  broadcastEvent({
    type: 'sync:refresh',
    entity: 'standards',
    actorName: req.user!.fullName,
    summary: `Cập nhật bài kiểm tra: ${name}`,
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

app.post('/api/standard-sets', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const name = String(b.name || '').trim();
  const description = String(b.description || '').trim();
  const cloneFromSetId = typeof b.cloneFromSetId === 'string' ? b.cloneFromSetId.trim() : '';
  const isDefault = Boolean(b.isDefault);

  if (name.length < 2) {
    res.status(400).json({error: 'Vui lòng nhập tên bộ tiêu chuẩn (tối thiểu 2 ký tự).'});
    return;
  }

  const id = generateId('stdset');
  const now = new Date().toISOString();
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM standard_sets').get() as {m: number}).m;
  const sourceSetId =
    cloneFromSetId &&
    db.prepare('SELECT id FROM standard_sets WHERE id = ?').get(cloneFromSetId)
      ? cloneFromSetId
      : getDefaultStandardSetId();

  db.exec('BEGIN');
  try {
    if (isDefault) {
      db.exec('UPDATE standard_sets SET is_default = 0;');
    }
    db.prepare(`
      INSERT INTO standard_sets (id, name, description, is_default, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, name, description, isDefault ? 1 : 0, maxOrder + 1, now);

    const exercises = db.prepare('SELECT id FROM exercises').all() as Array<{id: string}>;
    const sourceRows = db
      .prepare('SELECT exercise_id, gioi_threshold, kha_threshold, dat_threshold FROM standards WHERE standard_set_id = ?')
      .all(sourceSetId) as Array<{exercise_id: string; gioi_threshold: number; kha_threshold: number; dat_threshold: number}>;
    const sourceMap = new Map(sourceRows.map((r) => [r.exercise_id, r]));

    const insertStd = db.prepare(`
      INSERT INTO standards (id, standard_set_id, exercise_id, gender, age_group, gioi_threshold, kha_threshold, dat_threshold)
      VALUES (?, ?, ?, 'nam', 'under_36', ?, ?, ?)
    `);
    for (const ex of exercises) {
      const src = sourceMap.get(ex.id);
      insertStd.run(
        generateId('std'),
        id,
        ex.id,
        src ? Number(src.gioi_threshold) : 10,
        src ? Number(src.kha_threshold) : 8,
        src ? Number(src.dat_threshold) : 6
      );
    }
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({error: 'Không thể tạo bộ tiêu chuẩn mới.'});
    return;
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'standards',
    actorName: req.user!.fullName,
    summary: `Thêm bộ tiêu chuẩn: ${name}`,
    timestamp: now,
  });
  res.status(201).json({id});
});

app.put('/api/standard-sets/:id', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare('SELECT id, is_default FROM standard_sets WHERE id = ?').get(id) as
    | {id: string; is_default: number}
    | undefined;
  if (!existing) {
    res.status(404).json({error: 'Không tìm thấy bộ tiêu chuẩn.'});
    return;
  }

  const b = req.body as Record<string, unknown>;
  const name = String(b.name || '').trim();
  const description = String(b.description || '').trim();
  const makeDefault = Boolean(b.isDefault);

  if (name.length < 2) {
    res.status(400).json({error: 'Tên bộ tiêu chuẩn không được để trống.'});
    return;
  }

  db.exec('BEGIN');
  try {
    if (makeDefault) {
      db.exec('UPDATE standard_sets SET is_default = 0;');
    }
    db.prepare('UPDATE standard_sets SET name = ?, description = ?, is_default = ? WHERE id = ?').run(
      name,
      description,
      makeDefault ? 1 : existing.is_default,
      id
    );
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({error: 'Không thể cập nhật bộ tiêu chuẩn.'});
    return;
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'standards',
    actorName: req.user!.fullName,
    summary: `Cập nhật bộ tiêu chuẩn: ${name}`,
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

app.delete('/api/standard-sets/:id', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const allSets = db
    .prepare('SELECT id, name, is_default FROM standard_sets ORDER BY is_default DESC, sort_order ASC')
    .all() as Array<{id: string; name: string; is_default: number}>;

  if (allSets.length <= 1) {
    res.status(400).json({error: 'Hệ thống phải giữ lại tối thiểu 1 bộ tiêu chuẩn.'});
    return;
  }
  const target = allSets.find((s) => s.id === id);
  if (!target) {
    res.status(404).json({error: 'Không tìm thấy bộ tiêu chuẩn cần xóa.'});
    return;
  }

  const fallback = allSets.find((s) => s.id !== id)!;
  const impactedSessions = db
    .prepare('SELECT id FROM sessions WHERE standard_set_id = ?')
    .all(id) as Array<{id: string}>;

  db.exec('BEGIN');
  try {
    if (target.is_default) {
      db.prepare('UPDATE standard_sets SET is_default = 1 WHERE id = ?').run(fallback.id);
    }
    db.prepare('UPDATE sessions SET standard_set_id = ? WHERE standard_set_id = ?').run(fallback.id, id);
    db.prepare('DELETE FROM standard_sets WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.status(500).json({error: 'Không thể xóa bộ tiêu chuẩn.'});
    return;
  }

  for (const ses of impactedSessions) {
    recalculateGradesForSession(ses.id);
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'standards',
    actorName: req.user!.fullName,
    summary: `Xóa bộ tiêu chuẩn: ${target.name}`,
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

app.put('/api/standards', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const {standardSetId, exerciseId, gioiThreshold, khaThreshold, datThreshold} = req.body as Record<string, unknown>;
  const exId = String(exerciseId || '');
  const requestedSetId = typeof standardSetId === 'string' && standardSetId.trim() ? standardSetId.trim() : getDefaultStandardSetId();
  const gioi = Number(gioiThreshold);
  const kha = Number(khaThreshold);
  const dat = Number(datThreshold);

  if (!exId || Number.isNaN(gioi) || Number.isNaN(kha) || Number.isNaN(dat)) {
    res.status(400).json({error: 'Ngưỡng điểm không hợp lệ.'});
    return;
  }

  const setExists = db.prepare('SELECT id FROM standard_sets WHERE id = ?').get(requestedSetId);
  if (!setExists) {
    res.status(404).json({error: 'Không tìm thấy bộ tiêu chuẩn đang chỉnh sửa.'});
    return;
  }

  try {
    db.prepare(`
      INSERT INTO standards (id, standard_set_id, exercise_id, gender, age_group, gioi_threshold, kha_threshold, dat_threshold)
      VALUES (?, ?, ?, 'nam', 'under_36', ?, ?, ?)
      ON CONFLICT(standard_set_id, exercise_id) DO UPDATE SET
        gioi_threshold = excluded.gioi_threshold,
        kha_threshold = excluded.kha_threshold,
        dat_threshold = excluded.dat_threshold
    `).run(generateId('std'), requestedSetId, exId, gioi, kha, dat);
  } catch {
    res.status(500).json({error: 'Không thể lưu thang điểm chuẩn.'});
    return;
  }

  recalculateGradesForExercise(exId, requestedSetId);

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'standards',
    actorName: req.user!.fullName,
    summary: 'Cập nhật thang điểm tiêu chuẩn và tự động tính lại xếp loại',
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

// ==================== USER ACCOUNTS & SETTINGS & BACKUP ====================

app.get('/api/users', requireAuth, requireRoles('commander'), (_req, res) => {
  res.json({users: getAllUsersSafe()});
});

app.post('/api/users', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const username = String(b.username || '').trim().toLowerCase();
  const password = String(b.password || '');
  const fullName = String(b.fullName || '').trim();
  const rank = String(b.rank || '').trim();
  const role: UserRole = ['commander', 'officer', 'viewer'].includes(String(b.role))
    ? (String(b.role) as UserRole)
    : 'viewer';
  const companyId = b.companyId ? String(b.companyId).trim() : null;

  if (!/^[a-z0-9_.-]{3,32}$/.test(username) || password.length < 6 || !fullName) {
    res.status(400).json({error: 'Tên đăng nhập (3–32 ký tự), họ tên và mật khẩu (≥ 6 ký tự) là bắt buộc.'});
    return;
  }

  const id = generateId('usr');
  try {
    db.prepare(`
      INSERT INTO users (id, username, password_hash, full_name, rank, role, company_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, username, hashPassword(password), fullName, rank, role, companyId, new Date().toISOString());
  } catch {
    res.status(400).json({error: 'Tên đăng nhập đã tồn tại trong hệ thống.'});
    return;
  }

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'users',
    actorName: req.user!.fullName,
    summary: `Cấp tài khoản LAN cho ${fullName}`,
    timestamp: new Date().toISOString(),
  });
  res.status(201).json({id});
});

app.delete('/api/users/:id', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  if (id === req.user!.id) {
    res.status(400).json({error: 'Không thể tự xóa tài khoản Chỉ huy đang đăng nhập.'});
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  broadcastEvent({
    type: 'sync:refresh',
    entity: 'users',
    actorName: req.user!.fullName,
    summary: 'Đã thu hồi một tài khoản truy cập LAN',
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

app.put('/api/settings', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const updated = updateSettings({
    unitName: typeof b.unitName === 'string' ? b.unitName : undefined,
    parentUnitName: typeof b.parentUnitName === 'string' ? b.parentUnitName : undefined,
    passRateTarget: b.passRateTarget !== undefined ? Number(b.passRateTarget) : undefined,
  });
  broadcastEvent({
    type: 'sync:refresh',
    entity: 'settings',
    actorName: req.user!.fullName,
    summary: 'Cập nhật thông tin đơn vị',
    timestamp: new Date().toISOString(),
  });
  res.json(updated);
});

app.post('/api/admin/seed-sample', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  seedSampleBattalionData(req.user!.fullName);
  broadcastEvent({
    type: 'sync:refresh',
    entity: 'all',
    actorName: req.user!.fullName,
    summary: 'Nạp dữ liệu mẫu Tiểu đoàn 1',
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

app.get('/api/backup/export', requireAuth, requireRoles('commander'), (_req, res) => {
  const data = exportFullBackup();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="quanluc-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(data, null, 2));
});

app.post('/api/backup/restore', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  try {
    restoreFromBackup(req.body as Record<string, unknown>);
    broadcastEvent({
      type: 'sync:refresh',
      entity: 'all',
      actorName: req.user!.fullName,
      summary: 'Khôi phục cơ sở dữ liệu từ tệp sao lưu JSON',
      timestamp: new Date().toISOString(),
    });
    res.json({ok: true});
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Khôi phục dữ liệu thất bại.'});
  }
});

// ==================== RELEASE PACKAGE DOWNLOADS ====================

const RELEASE_DIR = path.resolve(process.cwd(), 'release');
const ALLOWED_RELEASE_FILES: Array<{name: string; label: string; category: 'exe' | 'pdf' | 'doc'}> = [
  {name: 'QuanLyTheLuc-TSQCB.exe', label: 'Ứng dụng Desktop Windows 64-bit (.exe)', category: 'exe'},
  {name: 'USER_MANUAL.pdf', label: 'Hướng dẫn Sử dụng chi tiết (PDF)', category: 'pdf'},
  {name: 'RELEASE_NOTES.pdf', label: 'Ghi chú Phát hành v1.1.1 (PDF)', category: 'pdf'},
  {name: 'THUYET_MINH_UNG_DUNG.pdf', label: 'Bản thuyết minh Ứng dụng (PDF)', category: 'pdf'},
  {name: 'HUONG_DAN_NHANH.txt', label: 'Hướng dẫn khởi chạy nhanh (TXT)', category: 'doc'},
  {name: 'USER_MANUAL.md', label: 'Hướng dẫn Sử dụng (Markdown)', category: 'doc'},
  {name: 'RELEASE_NOTES.md', label: 'Ghi chú Phát hành (Markdown)', category: 'doc'},
  {name: 'THUYET_MINH_UNG_DUNG.md', label: 'Bản thuyết minh Ứng dụng (Markdown)', category: 'doc'},
];
const ALLOWED_RELEASE_SET = new Set(ALLOWED_RELEASE_FILES.map((f) => f.name));
const downloadTokens = new Map<string, {filename: string; expiresAt: number}>();
const releaseHashCache = new Map<string, {mtimeMs: number; size: number; sha256: string}>();
const MAX_RELEASE_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MiB per chunk (safely under 32 MiB proxy limit)

function readReleaseMeta(): {buildId?: string; builtAt?: string; downloadExeFileName?: string} | null {
  try {
    const metaPath = path.join(RELEASE_DIR, 'release-meta.json');
    if (!fs.existsSync(metaPath)) return null;
    return JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
      buildId?: string;
      builtAt?: string;
      downloadExeFileName?: string;
    };
  } catch {
    return null;
  }
}

function getReleaseFileSha256(fullPath: string, stat: fs.Stats): string {
  const cached = releaseHashCache.get(fullPath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.sha256;
  }
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(fullPath, 'r');
  try {
    const chunkBuf = Buffer.allocUnsafe(1024 * 1024);
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, chunkBuf, 0, chunkBuf.length, null)) > 0) {
      hash.update(chunkBuf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  const sha256 = hash.digest('hex');
  releaseHashCache.set(fullPath, {mtimeMs: stat.mtimeMs, size: stat.size, sha256});
  return sha256;
}

app.get('/api/release/files', requireAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const meta = readReleaseMeta();
  const files: Array<{
    name: string;
    downloadName: string;
    label: string;
    category: string;
    sizeBytes: number;
    sha256: string;
    updatedAt: string;
    buildId?: string;
  }> = [];
  for (const item of ALLOWED_RELEASE_FILES) {
    const fullPath = path.join(RELEASE_DIR, item.name);
    try {
      const stat = fs.statSync(fullPath);
      if (stat.isFile()) {
        const isExe = item.category === 'exe';
        files.push({
          name: item.name,
          downloadName:
            isExe && meta?.downloadExeFileName ? meta.downloadExeFileName : item.name,
          label: item.label,
          category: item.category,
          sizeBytes: stat.size,
          sha256: getReleaseFileSha256(fullPath, stat),
          updatedAt: stat.mtime.toISOString(),
          buildId: isExe ? meta?.buildId : undefined,
        });
      }
    } catch {
      // File not present in this runtime
    }
  }
  res.json({files, buildId: meta?.buildId || null, builtAt: meta?.builtAt || null});
});

app.get('/api/release/chunk/:filename', requireAuth, (req, res) => {
  const filename = String(req.params.filename || '');
  if (!ALLOWED_RELEASE_SET.has(filename)) {
    res.status(400).json({error: 'Tệp yêu cầu không hợp lệ.'});
    return;
  }
  const fullPath = path.join(RELEASE_DIR, filename);
  let stat: fs.Stats;
  try {
    stat = fs.statSync(fullPath);
  } catch {
    res.status(404).json({error: 'Không tìm thấy tệp phát hành.'});
    return;
  }

  const start = Number(req.query.start ?? 0);
  const requestedEnd = Number(req.query.end ?? Math.min(stat.size - 1, start + MAX_RELEASE_CHUNK_BYTES - 1));
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(requestedEnd) ||
    start < 0 ||
    start >= stat.size ||
    requestedEnd < start
  ) {
    res.status(416).json({error: 'Phạm vi byte không hợp lệ.'});
    return;
  }

  const end = Math.min(requestedEnd, stat.size - 1, start + MAX_RELEASE_CHUNK_BYTES - 1);
  const length = end - start + 1;

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Length', String(length));
  res.setHeader('Cache-Control', 'no-store');
  const stream = fs.createReadStream(fullPath, {start, end});
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.end();
  });
  stream.pipe(res);
});

app.post('/api/release/download-token', requireAuth, (req, res) => {
  const filename = String((req.body as Record<string, unknown>)?.filename || '');
  if (!ALLOWED_RELEASE_SET.has(filename)) {
    res.status(400).json({error: 'Tệp yêu cầu không hợp lệ.'});
    return;
  }
  const fullPath = path.join(RELEASE_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({error: 'Không tìm thấy tệp phát hành.'});
    return;
  }

  const now = Date.now();
  for (const [k, v] of downloadTokens.entries()) {
    if (v.expiresAt < now) downloadTokens.delete(k);
  }

  const token = crypto.randomBytes(24).toString('hex');
  downloadTokens.set(token, {filename, expiresAt: now + 60_000});
  res.json({token, url: `/api/release/download/${encodeURIComponent(filename)}?dt=${token}`});
});

app.get('/api/release/download/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  const token = String(req.query.dt || '');
  if (!ALLOWED_RELEASE_SET.has(filename)) {
    res.status(400).json({error: 'Tệp không hợp lệ.'});
    return;
  }
  const record = downloadTokens.get(token);
  if (!record || record.filename !== filename || record.expiresAt < Date.now()) {
    downloadTokens.delete(token);
    res.status(401).json({error: 'Liên kết tải xuống đã hết hạn hoặc không hợp lệ.'});
    return;
  }
  downloadTokens.delete(token);

  const fullPath = path.join(RELEASE_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({error: 'Không tìm thấy tệp phát hành.'});
    return;
  }

  const meta = readReleaseMeta();
  const downloadAsName =
    filename === 'QuanLyTheLuc-TSQCB.exe' && meta?.downloadExeFileName
      ? meta.downloadExeFileName
      : filename;

  // Stream with Transfer-Encoding: chunked (no Content-Length) to bypass 32 MiB HTTP/1.1 proxy buffers
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${downloadAsName}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Accel-Buffering', 'no');
  const stream = fs.createReadStream(fullPath, {highWaterMark: 64 * 1024});
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.end();
  });
  stream.pipe(res);
});

// ==================== EXPORTS & VITE / STATIC MOUNTING ====================

export {app, server, PORT, getLocalLanUrls};

const DEV_CACHE_KILLER_SW = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (_) {}
    await self.clients.claim();
    try { await self.registration.unregister(); } catch (_) {}
  })());
});
self.addEventListener('fetch', () => {});
`;

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    app.get(['/dev-sw.js', '/sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(DEV_CACHE_KILLER_SW);
    });
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : {server},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    const urls = getLocalLanUrls();
    console.log(`Quân Lực Local/LAN Server running on http://localhost:${PORT}`);
    console.log(`LAN access URLs: ${urls.join(', ')}`);
  });
}

if (process.env.QUANLUC_STANDALONE !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
