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
  getSettings,
  hasCommanderAccount,
  hashPassword,
  initDatabase,
  recalculateGradesForExercise,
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

function getLocalLanUrls(): string[] {
  const nets = os.networkInterfaces();
  const urls: string[] = [];
  for (const name of Object.keys(nets)) {
    const entries = nets[name] || [];
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${PORT}`);
      }
    }
  }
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
  const tracked: TrackedWsClient = {ws, info: null, ip: rawIp};
  wsClients.add(tracked);

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString()) as {type?: string; token?: string};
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
    wsClients.delete(tracked);
    broadcastPresence();
  });
});

// ==================== AUTH ROUTES ====================

app.get('/api/auth/status', (_req, res) => {
  const settings = getSettings();
  res.json({
    needsSetup: !hasCommanderAccount(),
    unitName: settings.unitName,
    parentUnitName: settings.parentUnitName,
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
  res.json({user: req.user});
});

// ==================== BOOTSTRAP & LAN INFO ====================

app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res) => {
  const includeUsers = req.user?.role === 'commander';
  res.json(getBootstrapSnapshot(includeUsers));
});

app.get('/api/lan-info', requireAuth, (_req, res) => {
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
  const birthYear = Number(b.birthYear);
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
    res.status(400).json({error: 'Thông tin quân nhân chưa đầy đủ hoặc năm sinh không hợp lệ.'});
    return;
  }

  const now = new Date().toISOString();
  const id = generateId('sol');
  try {
    db.prepare(`
      INSERT INTO soldiers (
        id, code, full_name, rank, position, birth_year, gender,
        company_id, platoon_id, height_cm, weight_kg,
        health_category, exempt_exercise_ids, health_note, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id, code, fullName, rank, position, birthYear, gender,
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
    actorName: req.user!.fullName,
    summary: `Thêm hồ sơ ${rank} ${fullName}`,
    timestamp: now,
  });
  res.status(201).json({id});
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
  const birthYear = Number(b.birthYear);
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
        code = ?, full_name = ?, rank = ?, position = ?, birth_year = ?, gender = ?,
        company_id = ?, platoon_id = ?, height_cm = ?, weight_kg = ?,
        health_category = ?, exempt_exercise_ids = ?, health_note = ?, updated_at = ?
      WHERE id = ?
    `).run(
      code, fullName, rank, position, birthYear, gender,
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
  const notes = String(b.notes || '').trim();

  if (!title || !date) {
    res.status(400).json({error: 'Vui lòng nhập tên đợt kiểm tra và ngày tổ chức.'});
    return;
  }

  const id = generateId('ses');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO sessions (id, title, session_type, date, location, status, unit_scope, notes, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, title, sessionType, date, location, status, unitScope, notes, req.user!.fullName, now);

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
  const notes = String(b.notes || '').trim();

  if (!title || !date) {
    res.status(400).json({error: 'Tên đợt kiểm tra và ngày không được trống.'});
    return;
  }

  db.prepare(`
    UPDATE sessions SET title = ?, session_type = ?, date = ?, location = ?, status = ?, unit_scope = ?, notes = ?
    WHERE id = ?
  `).run(title, sessionType, date, location, status, unitScope, notes, id);

  broadcastEvent({
    type: 'sync:refresh',
    entity: 'sessions',
    actorName: req.user!.fullName,
    summary: `Cập nhật đợt kiểm tra: ${title}`,
    timestamp: new Date().toISOString(),
  });
  res.json({ok: true});
});

app.delete('/api/sessions/:id', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  broadcastEvent({
    type: 'sync:refresh',
    entity: 'sessions',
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
      const rawVal = isExempt ? null : parseMeasurementInput(inputStr, exercise.unit);
      const ageGroup = getAgeGroup(soldier.birthYear);
      const std = findStandard(standards, exercise.id, soldier.gender, ageGroup);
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
  const unit = ['giay', 'phut_giay', 'lan', 'met', 'dat_khong_dat'].includes(String(b.unit))
    ? (String(b.unit) as Exercise['unit'])
    : 'lan';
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

  if (!name || !code) {
    res.status(400).json({error: 'Vui lòng nhập tên và mã bài kiểm tra.'});
    return;
  }

  const id = generateId('ex');
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM exercises').get() as {m: number}).m;

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO exercises (id, code, name, unit, direction, is_mandatory, is_custom, description, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(id, code, name, unit, direction, isMandatory ? 1 : 0, description, maxOrder + 1);

    const insertStd = db.prepare(`
      INSERT INTO standards (id, exercise_id, gender, age_group, gioi_threshold, kha_threshold, dat_threshold)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const genders: Array<'nam' | 'nu'> = ['nam', 'nu'];
    const ageGroups: Array<'under_36' | '36_40' | '41_45' | 'over_45'> = ['under_36', '36_40', '41_45', 'over_45'];
    for (const g of genders) {
      for (const ag of ageGroups) {
        insertStd.run(generateId('std'), id, g, ag, defaultGioi, defaultKha, defaultDat);
      }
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

app.put('/api/standards', requireAuth, requireRoles('commander'), (req: AuthedRequest, res) => {
  const {exerciseId, gender, ageGroup, gioiThreshold, khaThreshold, datThreshold} = req.body as Record<string, unknown>;
  const exId = String(exerciseId || '');
  const g = gender === 'nu' ? 'nu' : 'nam';
  const ag = ['under_36', '36_40', '41_45', 'over_45'].includes(String(ageGroup)) ? String(ageGroup) : 'under_36';
  const gioi = Number(gioiThreshold);
  const kha = Number(khaThreshold);
  const dat = Number(datThreshold);

  if (!exId || Number.isNaN(gioi) || Number.isNaN(kha) || Number.isNaN(dat)) {
    res.status(400).json({error: 'Ngưỡng điểm không hợp lệ.'});
    return;
  }

  db.prepare(`
    INSERT INTO standards (id, exercise_id, gender, age_group, gioi_threshold, kha_threshold, dat_threshold)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(exercise_id, gender, age_group) DO UPDATE SET
      gioi_threshold = excluded.gioi_threshold,
      kha_threshold = excluded.kha_threshold,
      dat_threshold = excluded.dat_threshold
  `).run(generateId('std'), exId, g, ag, gioi, kha, dat);

  recalculateGradesForExercise(exId);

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

// ==================== EXPORTS & VITE / STATIC MOUNTING ====================

export {app, server, PORT, getLocalLanUrls};

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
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
