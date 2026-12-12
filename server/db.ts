import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {
  evaluateExerciseGrade,
  findStandard,
  formatMeasurementValue,
  getAgeGroup,
} from '../src/shared/scoring.ts';
import type {
  AuthUser,
  BootstrapSnapshot,
  Exercise,
  FitnessStandard,
  HealthLog,
  Soldier,
  SystemSettings,
  TestResult,
  TestSession,
  Unit,
  UserRole,
} from '../src/shared/types.ts';

const DATA_DIR = process.env.QUANLUC_DATA_DIR
  ? path.resolve(process.env.QUANLUC_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'quanluc.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, {recursive: true});
}

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('company', 'platoon')),
      parent_id TEXT REFERENCES units(id) ON DELETE CASCADE,
      commander_name TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      rank TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('commander', 'officer', 'viewer')),
      company_id TEXT REFERENCES units(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS soldiers (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      rank TEXT NOT NULL,
      position TEXT NOT NULL DEFAULT '',
      birth_year INTEGER NOT NULL,
      gender TEXT NOT NULL CHECK(gender IN ('nam', 'nu')),
      company_id TEXT NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
      platoon_id TEXT REFERENCES units(id) ON DELETE SET NULL,
      height_cm REAL,
      weight_kg REAL,
      health_category TEXT NOT NULL DEFAULT 'loai_1' CHECK(health_category IN ('loai_1', 'loai_2', 'loai_3', 'tam_mien')),
      exempt_exercise_ids TEXT NOT NULL DEFAULT '[]',
      health_note TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      unit TEXT NOT NULL CHECK(unit IN ('giay', 'phut_giay', 'lan', 'met', 'dat_khong_dat')),
      direction TEXT NOT NULL CHECK(direction IN ('lower_better', 'higher_better', 'pass_fail')),
      is_mandatory INTEGER NOT NULL DEFAULT 1,
      is_custom INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS standards (
      id TEXT PRIMARY KEY,
      exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      gender TEXT NOT NULL CHECK(gender IN ('nam', 'nu')),
      age_group TEXT NOT NULL CHECK(age_group IN ('under_36', '36_40', '41_45', 'over_45')),
      gioi_threshold REAL NOT NULL,
      kha_threshold REAL NOT NULL,
      dat_threshold REAL NOT NULL,
      UNIQUE(exercise_id, gender, age_group)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      session_type TEXT NOT NULL CHECK(session_type IN ('dinh_ky', 'dot_xuat', 'tong_kiem_tra')),
      date TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'active', 'completed')),
      unit_scope TEXT NOT NULL DEFAULT 'all',
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS results (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      soldier_id TEXT NOT NULL REFERENCES soldiers(id) ON DELETE CASCADE,
      exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      raw_value REAL,
      display_value TEXT NOT NULL DEFAULT '',
      grade TEXT NOT NULL DEFAULT 'chua_nhap',
      is_exempt INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(session_id, soldier_id, exercise_id)
    );

    CREATE TABLE IF NOT EXISTS health_logs (
      id TEXT PRIMARY KEY,
      soldier_id TEXT NOT NULL REFERENCES soldiers(id) ON DELETE CASCADE,
      recorded_date TEXT NOT NULL,
      health_category TEXT NOT NULL CHECK(health_category IN ('loai_1', 'loai_2', 'loai_3', 'tam_mien')),
      condition_title TEXT NOT NULL,
      exempt_exercise_ids TEXT NOT NULL DEFAULT '[]',
      expected_recovery_date TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  ensureDefaultSettings();
  ensureDefaultExercisesAndStandards();
  ensureEnvCommanderIfConfigured();
}

function ensureDefaultSettings(): void {
  const existing = db.prepare('SELECT value FROM settings WHERE key = ?').get('unit_name');
  if (!existing) {
    const insert = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
    insert.run('unit_name', 'Tiểu đoàn 1 — Trung đoàn Bộ binh');
    insert.run('parent_unit_name', 'Sư đoàn 308 — Quân đoàn 12');
    insert.run('pass_rate_target', '80');
  }
}

export function ensureDefaultExercisesAndStandards(): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM exercises').get() as {cnt: number};
  if (countRow.cnt > 0) return;

  const insertEx = db.prepare(`
    INSERT INTO exercises (id, code, name, unit, direction, is_mandatory, is_custom, description, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const defaults: Array<[string, string, string, string, string, number, number, string, number]> = [
    ['ex_100m', 'CHAY_100M', 'Chạy 100m', 'giay', 'lower_better', 1, 0, 'Đánh giá sức nhanh theo chuẩn QĐNDVN (giây)', 1],
    ['ex_3000m', 'CHAY_3000M', 'Chạy 3000m vũ trang', 'phut_giay', 'lower_better', 1, 0, 'Đánh giá sức bền mang trang bị (phút:giây)', 2],
    ['ex_xadon', 'CO_TAY_XA_DON', 'Co tay xà đơn', 'lan', 'higher_better', 1, 0, 'Sức mạnh thân trên (số lần kéo chuẩn kỹ thuật)', 3],
    ['ex_boi', 'BOI_100M', 'Bơi quân sự 100m', 'dat_khong_dat', 'pass_fail', 1, 0, 'Hoàn thành cự ly 100m không chạm đáy/bấu thành', 4],
    ['ex_batxa', 'BAT_XA_TAI_CHO', 'Bật xa tại chỗ', 'met', 'higher_better', 0, 0, 'Nội dung bổ trợ sức bật đôi chân (mét)', 5],
  ];

  for (const row of defaults) {
    insertEx.run(...row);
  }

  const insertStd = db.prepare(`
    INSERT INTO standards (id, exercise_id, gender, age_group, gioi_threshold, kha_threshold, dat_threshold)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  // Grounded QĐNDVN standards (Thông tư hướng dẫn rèn luyện thể lực quân nhân)
  const stdRows: Array<[string, string, string, string, number, number, number]> = [
    // Chạy 100m (seconds - lower is better)
    ['std_100_m_1', 'ex_100m', 'nam', 'under_36', 13.5, 14.0, 14.6],
    ['std_100_m_2', 'ex_100m', 'nam', '36_40', 14.2, 14.8, 15.5],
    ['std_100_m_3', 'ex_100m', 'nam', '41_45', 14.8, 15.5, 16.3],
    ['std_100_m_4', 'ex_100m', 'nam', 'over_45', 15.5, 16.2, 17.0],
    ['std_100_f_1', 'ex_100m', 'nu', 'under_36', 15.8, 16.5, 17.5],
    ['std_100_f_2', 'ex_100m', 'nu', '36_40', 16.5, 17.3, 18.2],
    ['std_100_f_3', 'ex_100m', 'nu', '41_45', 17.2, 18.0, 19.0],
    ['std_100_f_4', 'ex_100m', 'nu', 'over_45', 18.0, 18.8, 19.8],

    // Chạy 3000m vũ trang (seconds - lower is better)
    // Nam <=35: Giỏi <= 12:45 (765s), Khá <= 13:25 (805s), Đạt <= 14:10 (850s)
    ['std_3k_m_1', 'ex_3000m', 'nam', 'under_36', 765, 805, 850],
    ['std_3k_m_2', 'ex_3000m', 'nam', '36_40', 810, 855, 900],
    ['std_3k_m_3', 'ex_3000m', 'nam', '41_45', 855, 900, 960],
    ['std_3k_m_4', 'ex_3000m', 'nam', 'over_45', 900, 960, 1020],
    ['std_3k_f_1', 'ex_3000m', 'nu', 'under_36', 870, 930, 990],
    ['std_3k_f_2', 'ex_3000m', 'nu', '36_40', 920, 980, 1040],
    ['std_3k_f_3', 'ex_3000m', 'nu', '41_45', 970, 1030, 1100],
    ['std_3k_f_4', 'ex_3000m', 'nu', 'over_45', 1020, 1080, 1150],

    // Co tay xà đơn (reps - higher is better)
    ['std_xd_m_1', 'ex_xadon', 'nam', 'under_36', 13, 10, 8],
    ['std_xd_m_2', 'ex_xadon', 'nam', '36_40', 10, 8, 6],
    ['std_xd_m_3', 'ex_xadon', 'nam', '41_45', 8, 6, 4],
    ['std_xd_m_4', 'ex_xadon', 'nam', 'over_45', 6, 4, 3],
    ['std_xd_f_1', 'ex_xadon', 'nu', 'under_36', 8, 6, 4],
    ['std_xd_f_2', 'ex_xadon', 'nu', '36_40', 6, 4, 3],
    ['std_xd_f_3', 'ex_xadon', 'nu', '41_45', 5, 3, 2],
    ['std_xd_f_4', 'ex_xadon', 'nu', 'over_45', 4, 2, 1],

    // Bơi 100m (pass/fail: 1 = Đạt)
    ['std_boi_m_1', 'ex_boi', 'nam', 'under_36', 1, 1, 1],
    ['std_boi_m_2', 'ex_boi', 'nam', '36_40', 1, 1, 1],
    ['std_boi_m_3', 'ex_boi', 'nam', '41_45', 1, 1, 1],
    ['std_boi_m_4', 'ex_boi', 'nam', 'over_45', 1, 1, 1],
    ['std_boi_f_1', 'ex_boi', 'nu', 'under_36', 1, 1, 1],
    ['std_boi_f_2', 'ex_boi', 'nu', '36_40', 1, 1, 1],
    ['std_boi_f_3', 'ex_boi', 'nu', '41_45', 1, 1, 1],
    ['std_boi_f_4', 'ex_boi', 'nu', 'over_45', 1, 1, 1],

    // Bật xa tại chỗ (meters - higher is better)
    ['std_bx_m_1', 'ex_batxa', 'nam', 'under_36', 2.4, 2.25, 2.1],
    ['std_bx_m_2', 'ex_batxa', 'nam', '36_40', 2.25, 2.1, 1.95],
    ['std_bx_m_3', 'ex_batxa', 'nam', '41_45', 2.1, 1.95, 1.8],
    ['std_bx_m_4', 'ex_batxa', 'nam', 'over_45', 1.95, 1.8, 1.65],
    ['std_bx_f_1', 'ex_batxa', 'nu', 'under_36', 1.95, 1.8, 1.65],
    ['std_bx_f_2', 'ex_batxa', 'nu', '36_40', 1.85, 1.7, 1.55],
    ['std_bx_f_3', 'ex_batxa', 'nu', '41_45', 1.75, 1.6, 1.45],
    ['std_bx_f_4', 'ex_batxa', 'nu', 'over_45', 1.65, 1.5, 1.35],
  ];

  for (const s of stdRows) {
    insertStd.run(...s);
  }
}

function ensureEnvCommanderIfConfigured(): void {
  const envPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  if (!envPass) return;
  const commander = db.prepare("SELECT id FROM users WHERE role = 'commander' LIMIT 1").get() as {id: string} | undefined;
  const newHash = hashPassword(envPass);
  if (!commander) {
    db.prepare(`
      INSERT INTO users (id, username, password_hash, full_name, rank, role, company_id, created_at)
      VALUES (?, ?, ?, ?, ?, 'commander', NULL, ?)
    `).run('usr_commander', 'chihuy', newHash, 'Chỉ huy Tiểu đoàn', 'Thiếu tá', new Date().toISOString());
  } else {
    // Configured env passcode overrides claimed fallback hash
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, commander.id);
  }
}

export function hasCommanderAccount(): boolean {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'commander'").get() as {cnt: number};
  return row.cnt > 0;
}

export function seedSampleBattalionData(actorName: string): void {
  const existingUnits = db.prepare('SELECT COUNT(*) as cnt FROM units').get() as {cnt: number};
  if (existingUnits.cnt > 0) return;

  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    const insertUnit = db.prepare(`
      INSERT INTO units (id, name, code, type, parent_id, commander_name)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    // 3 Companies + 6 Platoons
    const unitsData: Array<[string, string, string, string, string | null, string]> = [
      ['u_c1', 'Đại đội 1 (Bộ binh)', 'C1', 'company', null, 'Đại úy Nguyễn Văn Hùng'],
      ['u_c2', 'Đại đội 2 (Bộ binh)', 'C2', 'company', null, 'Thượng úy Trần Quang Minh'],
      ['u_c3', 'Đại đội 3 (Hỏa lực)', 'C3', 'company', null, 'Đại úy Lê Đức Thắng'],
      ['u_c1_b1', 'Trung đội 1', 'C1-B1', 'platoon', 'u_c1', 'Trung úy Phạm Văn Tuấn'],
      ['u_c1_b2', 'Trung đội 2', 'C1-B2', 'platoon', 'u_c1', 'Thiếu úy Đỗ Minh Quân'],
      ['u_c2_b1', 'Trung đội 1', 'C2-B1', 'platoon', 'u_c2', 'Trung úy Hoàng Hải Nam'],
      ['u_c2_b2', 'Trung đội 2', 'C2-B2', 'platoon', 'u_c2', 'Thiếu úy Vũ Đình Khánh'],
      ['u_c3_b1', 'Trung đội ĐKZ', 'C3-B1', 'platoon', 'u_c3', 'Trung úy Bùi Quốc Anh'],
      ['u_c3_b2', 'Trung đội Cối 82', 'C3-B2', 'platoon', 'u_c3', 'Thiếu úy Ngô Văn Thành'],
    ];

    for (const u of unitsData) insertUnit.run(...u);

    const insertSoldier = db.prepare(`
      INSERT INTO soldiers (
        id, code, full_name, rank, position, birth_year, gender,
        company_id, platoon_id, height_cm, weight_kg,
        health_category, exempt_exercise_ids, health_note, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const soldiersSeed: Array<[string, string, string, string, string, number, string, string, string, number, number, string, string[], string]> = [
      ['s_01', 'QN-101', 'Nguyễn Văn Hùng', 'Đại úy', 'Đại đội trưởng', 1989, 'nam', 'u_c1', 'u_c1_b1', 172, 68, 'loai_1', [], 'Thể lực ổn định'],
      ['s_02', 'QN-102', 'Phạm Văn Tuấn', 'Trung úy', 'Trung đội trưởng', 1995, 'nam', 'u_c1', 'u_c1_b1', 175, 70, 'loai_1', [], ''],
      ['s_03', 'QN-103', 'Lê Hoàng Nam', 'Trung sĩ', 'Tiểu đội trưởng', 2002, 'nam', 'u_c1', 'u_c1_b1', 170, 64, 'loai_1', [], ''],
      ['s_04', 'QN-104', 'Trần Quốc Bảo', 'Hạ sĩ', 'Chiến sĩ', 2004, 'nam', 'u_c1', 'u_c1_b1', 169, 62, 'loai_1', [], ''],
      ['s_05', 'QN-105', 'Đỗ Minh Quân', 'Thiếu úy', 'Trung đội trưởng', 1998, 'nam', 'u_c1', 'u_c1_b2', 174, 69, 'loai_1', [], ''],
      ['s_06', 'QN-106', 'Vũ Tiến Đạt', 'Binh nhất', 'Chiến sĩ', 2005, 'nam', 'u_c1', 'u_c1_b2', 168, 60, 'loai_1', [], ''],
      ['s_07', 'QN-107', 'Nguyễn Đức Anh', 'Binh nhất', 'Chiến sĩ', 2005, 'nam', 'u_c1', 'u_c1_b2', 171, 66, 'loai_2', ['ex_3000m'], 'Căng cơ bắp chân nhẹ, theo dõi 2 tuần'],
      ['s_08', 'QN-108', 'Hoàng Văn Long', 'Trung sĩ', 'Khẩu đội trưởng', 2001, 'nam', 'u_c1', 'u_c1_b2', 173, 67, 'loai_1', [], ''],

      ['s_09', 'QN-201', 'Trần Quang Minh', 'Thượng úy', 'Đại đội trưởng', 1992, 'nam', 'u_c2', 'u_c2_b1', 173, 71, 'loai_1', [], ''],
      ['s_10', 'QN-202', 'Hoàng Hải Nam', 'Trung úy', 'Trung đội trưởng', 1996, 'nam', 'u_c2', 'u_c2_b1', 176, 72, 'loai_1', [], ''],
      ['s_11', 'QN-203', 'Đặng Công Vinh', 'Hạ sĩ', 'Tiểu đội trưởng', 2003, 'nam', 'u_c2', 'u_c2_b1', 170, 65, 'loai_1', [], ''],
      ['s_12', 'QN-204', 'Phan Thanh Tùng', 'Binh nhất', 'Chiến sĩ', 2004, 'nam', 'u_c2', 'u_c2_b1', 167, 59, 'loai_1', [], 'Cần kèm chạy bền 3000m'],
      ['s_13', 'QN-205', 'Vũ Đình Khánh', 'Thiếu úy', 'Trung đội trưởng', 1997, 'nam', 'u_c2', 'u_c2_b2', 171, 66, 'loai_1', [], ''],
      ['s_14', 'QN-206', 'Lương Văn Hải', 'Binh nhất', 'Chiến sĩ', 2005, 'nam', 'u_c2', 'u_c2_b2', 172, 64, 'loai_1', [], ''],
      ['s_15', 'QN-207', 'Nguyễn Thị Mai', 'Thượng úy QNCN', 'Y sĩ đơn vị', 1993, 'nu', 'u_c2', 'u_c2_b2', 162, 54, 'loai_1', [], ''],
      ['s_16', 'QN-208', 'Bùi Minh Hiếu', 'Hạ sĩ', 'Chiến sĩ', 2004, 'nam', 'u_c2', 'u_c2_b2', 169, 63, 'tam_mien', ['ex_100m', 'ex_3000m', 'ex_xadon', 'ex_boi'], 'Chấn thương dây chằng cổ chân trái đang phục hồi'],

      ['s_17', 'QN-301', 'Lê Đức Thắng', 'Đại úy', 'Đại đội trưởng', 1984, 'nam', 'u_c3', 'u_c3_b1', 171, 70, 'loai_1', [], 'Nhóm tuổi 41-45'],
      ['s_18', 'QN-302', 'Bùi Quốc Anh', 'Trung úy', 'Trung đội trưởng', 1995, 'nam', 'u_c3', 'u_c3_b1', 175, 73, 'loai_1', [], ''],
      ['s_19', 'QN-303', 'Tạ Văn Cường', 'Trung sĩ', 'Khẩu đội trưởng', 2002, 'nam', 'u_c3', 'u_c3_b1', 174, 71, 'loai_1', [], ''],
      ['s_20', 'QN-304', 'Mai Xuân Trường', 'Binh nhất', 'Pháo thủ', 2004, 'nam', 'u_c3', 'u_c3_b1', 172, 67, 'loai_1', [], ''],
      ['s_21', 'QN-305', 'Ngô Văn Thành', 'Thiếu úy', 'Trung đội trưởng', 1999, 'nam', 'u_c3', 'u_c3_b2', 173, 68, 'loai_1', [], ''],
      ['s_22', 'QN-306', 'Đinh Quang Huy', 'Hạ sĩ', 'Pháo thủ', 2003, 'nam', 'u_c3', 'u_c3_b2', 170, 65, 'loai_1', [], ''],
      ['s_23', 'QN-307', 'Trịnh Văn Kiên', 'Thiếu tá QNCN', 'Nhân viên kỹ thuật', 1980, 'nam', 'u_c3', 'u_c3_b2', 168, 66, 'loai_2', [], 'Trên 45 tuổi — rèn luyện duy trì sức khỏe'],
      ['s_24', 'QN-308', 'Phùng Đức Mạnh', 'Binh nhất', 'Chiến sĩ', 2005, 'nam', 'u_c3', 'u_c3_b2', 171, 63, 'loai_1', [], ''],
    ];

    for (const s of soldiersSeed) {
      insertSoldier.run(
        s[0], s[1], s[2], s[3], s[4], s[5], s[6],
        s[7], s[8], s[9], s[10], s[11], JSON.stringify(s[12]), s[13], now, now
      );
    }

    // 3 Sessions (2 completed for progression chart + 1 upcoming scheduled)
    const insertSession = db.prepare(`
      INSERT INTO sessions (id, title, session_type, date, location, status, unit_scope, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertSession.run(
      'ses_q3', 'Kiểm tra Thể lực Quý III/2026', 'dinh_ky', '2026-09-18',
      'Sân vận động & Hồ bơi Trung đoàn', 'completed', 'all',
      'Kiểm tra định kỳ toàn Tiểu đoàn giai đoạn huấn luyện 2', actorName, now
    );
    insertSession.run(
      'ses_q4', 'Tổng kiểm tra Thể lực Cuối năm 2026', 'tong_kiem_tra', '2026-12-05',
      'Thao trường tổng hợp Tiểu đoàn 1', 'active', 'all',
      'Đợt kiểm tra đánh giá danh hiệu đơn vị đạt tiêu chuẩn rèn luyện thể lực năm 2026', actorName, now
    );
    insertSession.run(
      'ses_q1_next', 'Kiểm tra Đầu năm & Sẵn sàng chiến đấu Quý I/2027', 'dinh_ky', '2027-01-20',
      'Thao trường tổng hợp Tiểu đoàn 1', 'scheduled', 'all',
      'Dự kiến kiểm tra đủ 4 nội dung bắt buộc cho 100% quân số', actorName, now
    );

    const exercises = getAllExercises();
    const standards = getAllStandards();
    const soldiers = getAllSoldiers();

    const insertResult = db.prepare(`
      INSERT INTO results (id, session_id, soldier_id, exercise_id, raw_value, display_value, grade, is_exempt, note, recorded_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Deterministic realistic scores for Q3 and Q4 (showing clear improvement in Q4)
    const basePerf: Record<string, [number, number, number, number]> = {
      // [100m sec, 3000m sec, xadon reps, boi 1/0]
      s_01: [14.0, 800, 11, 1],
      s_02: [13.2, 745, 15, 1],
      s_03: [13.4, 760, 14, 1],
      s_04: [13.9, 795, 11, 1],
      s_05: [13.3, 755, 14, 1],
      s_06: [14.2, 820, 9, 1],
      s_07: [14.1, 830, 10, 1],
      s_08: [13.6, 775, 13, 1],

      s_09: [13.5, 760, 13, 1],
      s_10: [13.1, 740, 16, 1],
      s_11: [13.8, 790, 12, 1],
      s_12: [14.8, 875, 7, 1], // Needs attention (Chưa đạt)
      s_13: [13.7, 780, 12, 1],
      s_14: [14.1, 815, 10, 1],
      s_15: [15.5, 860, 8, 1],
      s_16: [13.9, 805, 11, 1],

      s_17: [14.6, 840, 9, 1],
      s_18: [13.4, 758, 14, 1],
      s_19: [13.5, 762, 15, 1],
      s_20: [14.0, 802, 11, 1],
      s_21: [13.7, 785, 12, 1],
      s_22: [14.3, 835, 9, 1],
      s_23: [15.8, 930, 6, 1],
      s_24: [14.7, 862, 7, 1], // Slightly below standard in Q3, improves in Q4
    };

    const exMap = new Map(exercises.map((e) => [e.id, e]));

    for (const soldier of soldiers) {
      const perf = basePerf[soldier.id];
      if (!perf) continue;
      const ageGroup = getAgeGroup(soldier.birthYear);

      const sessionsToSeed: Array<{id: string; delta100: number; delta3k: number; deltaXd: number}> = [
        {id: 'ses_q3', delta100: 0.25, delta3k: 18, deltaXd: -1},
        {id: 'ses_q4', delta100: 0, delta3k: 0, deltaXd: 0},
      ];

      for (const ses of sessionsToSeed) {
        const vals: Record<string, number> = {
          ex_100m: Math.round((perf[0] + ses.delta100) * 10) / 10,
          ex_3000m: Math.round(perf[1] + ses.delta3k),
          ex_xadon: Math.max(1, perf[2] + ses.deltaXd),
          ex_boi: perf[3],
        };

        // s_24 improved nicely in Q4!
        if (soldier.id === 's_24' && ses.id === 'ses_q4') {
          vals.ex_100m = 14.3;
          vals.ex_3000m = 825;
          vals.ex_xadon = 9;
        }

        for (const exId of ['ex_100m', 'ex_3000m', 'ex_xadon', 'ex_boi']) {
          const ex = exMap.get(exId)!;
          const isExempt =
            ses.id === 'ses_q4' &&
            (soldier.healthCategory === 'tam_mien' || soldier.exemptExerciseIds.includes(exId));
          const rawVal = isExempt ? null : vals[exId];
          const std = findStandard(standards, exId, soldier.gender, ageGroup);
          const grade = evaluateExerciseGrade(rawVal, ex, std, isExempt, ageGroup);
          const display = isExempt ? 'Miễn' : formatMeasurementValue(rawVal, ex.unit);

          insertResult.run(
            generateId('res'),
            ses.id,
            soldier.id,
            exId,
            rawVal,
            display,
            grade,
            isExempt ? 1 : 0,
            isExempt ? soldier.healthNote : '',
            actorName,
            now
          );
        }
      }
    }

    // Seed 2 realistic health logs
    const insertHealth = db.prepare(`
      INSERT INTO health_logs (id, soldier_id, recorded_date, health_category, condition_title, exempt_exercise_ids, expected_recovery_date, notes, recorded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertHealth.run(
      generateId('hl'),
      's_16',
      '2026-11-28',
      'tam_mien',
      'Giãn dây chằng cổ chân trái trong huấn luyện vượt vật cản',
      JSON.stringify(['ex_100m', 'ex_3000m', 'ex_xadon', 'ex_boi']),
      '2026-12-28',
      'Quân y Tiểu đoàn chỉ định nghỉ tập cường độ cao 30 ngày, vật lý trị liệu hàng ngày.',
      'Thượng úy QNCN Nguyễn Thị Mai',
      now
    );
    insertHealth.run(
      generateId('hl'),
      's_07',
      '2026-12-01',
      'loai_2',
      'Căng cơ bắp chân phải mức độ nhẹ',
      JSON.stringify(['ex_3000m']),
      '2026-12-18',
      'Tạm miễn chạy 3000m vũ trang; vẫn tham gia kiểm tra 100m, xà đơn và bơi.',
      'Thượng úy QNCN Nguyễn Thị Mai',
      now
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getSettings(): SystemSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{key: string; value: string}>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    unitName: map.get('unit_name') || 'Tiểu đoàn 1 — Trung đoàn Bộ binh',
    parentUnitName: map.get('parent_unit_name') || 'Sư đoàn 308 — Quân đoàn 12',
    passRateTarget: Number(map.get('pass_rate_target') || 80),
  };
}

export function updateSettings(settings: Partial<SystemSettings>): SystemSettings {
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  if (settings.unitName !== undefined) upsert.run('unit_name', settings.unitName.trim());
  if (settings.parentUnitName !== undefined) upsert.run('parent_unit_name', settings.parentUnitName.trim());
  if (settings.passRateTarget !== undefined) upsert.run('pass_rate_target', String(Math.min(100, Math.max(50, Math.round(settings.passRateTarget)))));
  return getSettings();
}

export function getAllUnits(): Unit[] {
  const rows = db.prepare('SELECT id, name, code, type, parent_id, commander_name FROM units ORDER BY type ASC, code ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    code: String(r.code),
    type: r.type as 'company' | 'platoon',
    parentId: r.parent_id ? String(r.parent_id) : null,
    commanderName: String(r.commander_name || ''),
  }));
}

export function getAllSoldiers(): Soldier[] {
  const rows = db.prepare('SELECT * FROM soldiers WHERE active = 1 ORDER BY company_id ASC, code ASC').all() as Array<Record<string, unknown>>;
  return rows.map(mapSoldierRow);
}

export function mapSoldierRow(r: Record<string, unknown>): Soldier {
  let exempt: string[] = [];
  try {
    exempt = JSON.parse(String(r.exempt_exercise_ids || '[]'));
    if (!Array.isArray(exempt)) exempt = [];
  } catch {
    exempt = [];
  }
  return {
    id: String(r.id),
    code: String(r.code),
    fullName: String(r.full_name),
    rank: String(r.rank),
    position: String(r.position || ''),
    birthYear: Number(r.birth_year),
    gender: r.gender as 'nam' | 'nu',
    companyId: String(r.company_id),
    platoonId: r.platoon_id ? String(r.platoon_id) : null,
    heightCm: r.height_cm !== null && r.height_cm !== undefined ? Number(r.height_cm) : null,
    weightKg: r.weight_kg !== null && r.weight_kg !== undefined ? Number(r.weight_kg) : null,
    healthCategory: r.health_category as Soldier['healthCategory'],
    exemptExerciseIds: exempt,
    healthNote: String(r.health_note || ''),
    active: Boolean(r.active),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function getAllExercises(): Exercise[] {
  const rows = db.prepare('SELECT * FROM exercises ORDER BY sort_order ASC, name ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    unit: r.unit as Exercise['unit'],
    direction: r.direction as Exercise['direction'],
    isMandatory: Boolean(r.is_mandatory),
    isCustom: Boolean(r.is_custom),
    description: String(r.description || ''),
    sortOrder: Number(r.sort_order || 0),
  }));
}

export function getAllStandards(): FitnessStandard[] {
  const rows = db.prepare('SELECT * FROM standards').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    exerciseId: String(r.exercise_id),
    gender: r.gender as FitnessStandard['gender'],
    ageGroup: r.age_group as FitnessStandard['ageGroup'],
    gioiThreshold: Number(r.gioi_threshold),
    khaThreshold: Number(r.kha_threshold),
    datThreshold: Number(r.dat_threshold),
  }));
}

export function getAllSessions(): TestSession[] {
  const rows = db.prepare('SELECT * FROM sessions ORDER BY date DESC, created_at DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    sessionType: r.session_type as TestSession['sessionType'],
    date: String(r.date),
    location: String(r.location || ''),
    status: r.status as TestSession['status'],
    unitScope: String(r.unit_scope || 'all'),
    notes: String(r.notes || ''),
    createdBy: String(r.created_by || ''),
    createdAt: String(r.created_at),
  }));
}

export function getAllResults(): TestResult[] {
  const rows = db.prepare('SELECT * FROM results').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    sessionId: String(r.session_id),
    soldierId: String(r.soldier_id),
    exerciseId: String(r.exercise_id),
    rawValue: r.raw_value !== null && r.raw_value !== undefined ? Number(r.raw_value) : null,
    displayValue: String(r.display_value || ''),
    grade: r.grade as TestResult['grade'],
    isExempt: Boolean(r.is_exempt),
    note: String(r.note || ''),
    recordedBy: String(r.recorded_by || ''),
    updatedAt: String(r.updated_at),
  }));
}

export function getAllHealthLogs(): HealthLog[] {
  const rows = db.prepare('SELECT * FROM health_logs ORDER BY recorded_date DESC, created_at DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => {
    let exempt: string[] = [];
    try {
      exempt = JSON.parse(String(r.exempt_exercise_ids || '[]'));
    } catch {
      exempt = [];
    }
    return {
      id: String(r.id),
      soldierId: String(r.soldier_id),
      recordedDate: String(r.recorded_date),
      healthCategory: r.health_category as HealthLog['healthCategory'],
      conditionTitle: String(r.condition_title),
      exemptExerciseIds: Array.isArray(exempt) ? exempt : [],
      expectedRecoveryDate: String(r.expected_recovery_date || ''),
      notes: String(r.notes || ''),
      recordedBy: String(r.recorded_by || ''),
      createdAt: String(r.created_at),
    };
  });
}

export function getAllUsersSafe(): AuthUser[] {
  const rows = db.prepare('SELECT id, username, full_name, rank, role, company_id, created_at FROM users ORDER BY role ASC, username ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    username: String(r.username),
    fullName: String(r.full_name),
    rank: String(r.rank || ''),
    role: r.role as UserRole,
    companyId: r.company_id ? String(r.company_id) : null,
    createdAt: String(r.created_at),
  }));
}

export function getBootstrapSnapshot(includeUsers: boolean): BootstrapSnapshot {
  const snapshot: BootstrapSnapshot = {
    settings: getSettings(),
    units: getAllUnits(),
    soldiers: getAllSoldiers(),
    exercises: getAllExercises(),
    standards: getAllStandards(),
    sessions: getAllSessions(),
    results: getAllResults(),
    healthLogs: getAllHealthLogs(),
  };
  if (includeUsers) {
    snapshot.users = getAllUsersSafe();
  }
  return snapshot;
}

/**
 * Re-evaluates all stored results for an exercise whenever standards change.
 */
export function recalculateGradesForExercise(exerciseId: string): void {
  const exercises = getAllExercises();
  const ex = exercises.find((e) => e.id === exerciseId);
  if (!ex) return;
  const standards = getAllStandards();
  const soldiersMap = new Map(getAllSoldiers().map((s) => [s.id, s]));

  const rows = db.prepare('SELECT id, soldier_id, raw_value, is_exempt FROM results WHERE exercise_id = ?').all(exerciseId) as Array<Record<string, unknown>>;
  const updateStmt = db.prepare('UPDATE results SET grade = ?, display_value = ? WHERE id = ?');

  db.exec('BEGIN');
  try {
    for (const row of rows) {
      const soldier = soldiersMap.get(String(row.soldier_id));
      if (!soldier) continue;
      const ageGroup = getAgeGroup(soldier.birthYear);
      const isExempt = Boolean(row.is_exempt);
      const rawVal = row.raw_value !== null && row.raw_value !== undefined ? Number(row.raw_value) : null;
      const std = findStandard(standards, exerciseId, soldier.gender, ageGroup);
      const grade = evaluateExerciseGrade(rawVal, ex, std, isExempt, ageGroup);
      const display = isExempt ? 'Miễn' : formatMeasurementValue(rawVal, ex.unit);
      updateStmt.run(grade, display, String(row.id));
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function exportFullBackup(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: getSettings(),
    units: getAllUnits(),
    soldiers: getAllSoldiers(),
    exercises: getAllExercises(),
    standards: getAllStandards(),
    sessions: getAllSessions(),
    results: getAllResults(),
    healthLogs: getAllHealthLogs(),
  };
}

export function restoreFromBackup(payload: Record<string, unknown>): void {
  if (!payload || payload.schemaVersion !== 1) {
    throw new Error('Định dạng tệp sao lưu không hợp lệ hoặc không tương thích.');
  }
  const units = Array.isArray(payload.units) ? (payload.units as Unit[]) : [];
  const soldiers = Array.isArray(payload.soldiers) ? (payload.soldiers as Soldier[]) : [];
  const exercises = Array.isArray(payload.exercises) ? (payload.exercises as Exercise[]) : [];
  const standards = Array.isArray(payload.standards) ? (payload.standards as FitnessStandard[]) : [];
  const sessions = Array.isArray(payload.sessions) ? (payload.sessions as TestSession[]) : [];
  const results = Array.isArray(payload.results) ? (payload.results as TestResult[]) : [];
  const healthLogs = Array.isArray(payload.healthLogs) ? (payload.healthLogs as HealthLog[]) : [];
  const settings = (payload.settings || {}) as Partial<SystemSettings>;

  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM results;');
    db.exec('DELETE FROM health_logs;');
    db.exec('DELETE FROM sessions;');
    db.exec('DELETE FROM standards;');
    db.exec('DELETE FROM exercises;');
    db.exec('DELETE FROM soldiers;');
    db.exec('UPDATE users SET company_id = NULL;');
    db.exec('DELETE FROM units;');

    if (settings.unitName || settings.parentUnitName || settings.passRateTarget) {
      updateSettings(settings);
    }

    const insertUnit = db.prepare('INSERT INTO units (id, name, code, type, parent_id, commander_name) VALUES (?, ?, ?, ?, ?, ?)');
    // Insert companies first, then platoons
    for (const u of units.filter((x) => x.type === 'company')) {
      insertUnit.run(String(u.id), String(u.name), String(u.code), 'company', null, String(u.commanderName || ''));
    }
    for (const u of units.filter((x) => x.type === 'platoon')) {
      insertUnit.run(String(u.id), String(u.name), String(u.code), 'platoon', u.parentId ? String(u.parentId) : null, String(u.commanderName || ''));
    }

    const insertSoldier = db.prepare(`
      INSERT INTO soldiers (id, code, full_name, rank, position, birth_year, gender, company_id, platoon_id, height_cm, weight_kg, health_category, exempt_exercise_ids, health_note, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    for (const s of soldiers) {
      insertSoldier.run(
        String(s.id), String(s.code), String(s.fullName), String(s.rank), String(s.position || ''),
        Number(s.birthYear), s.gender === 'nu' ? 'nu' : 'nam', String(s.companyId),
        s.platoonId ? String(s.platoonId) : null, s.heightCm ?? null, s.weightKg ?? null,
        String(s.healthCategory || 'loai_1'), JSON.stringify(Array.isArray(s.exemptExerciseIds) ? s.exemptExerciseIds : []),
        String(s.healthNote || ''), String(s.createdAt || new Date().toISOString()), String(s.updatedAt || new Date().toISOString())
      );
    }

    const insertEx = db.prepare('INSERT INTO exercises (id, code, name, unit, direction, is_mandatory, is_custom, description, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const e of exercises) {
      insertEx.run(String(e.id), String(e.code), String(e.name), String(e.unit), String(e.direction), e.isMandatory ? 1 : 0, e.isCustom ? 1 : 0, String(e.description || ''), Number(e.sortOrder || 0));
    }

    const insertStd = db.prepare('INSERT INTO standards (id, exercise_id, gender, age_group, gioi_threshold, kha_threshold, dat_threshold) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const st of standards) {
      insertStd.run(String(st.id), String(st.exerciseId), String(st.gender), String(st.ageGroup), Number(st.gioiThreshold), Number(st.khaThreshold), Number(st.datThreshold));
    }

    const insertSes = db.prepare('INSERT INTO sessions (id, title, session_type, date, location, status, unit_scope, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const ses of sessions) {
      insertSes.run(String(ses.id), String(ses.title), String(ses.sessionType), String(ses.date), String(ses.location || ''), String(ses.status || 'scheduled'), String(ses.unitScope || 'all'), String(ses.notes || ''), String(ses.createdBy || ''), String(ses.createdAt || new Date().toISOString()));
    }

    const insertRes = db.prepare('INSERT INTO results (id, session_id, soldier_id, exercise_id, raw_value, display_value, grade, is_exempt, note, recorded_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const r of results) {
      insertRes.run(String(r.id), String(r.sessionId), String(r.soldierId), String(r.exerciseId), r.rawValue ?? null, String(r.displayValue || ''), String(r.grade || 'chua_nhap'), r.isExempt ? 1 : 0, String(r.note || ''), String(r.recordedBy || ''), String(r.updatedAt || new Date().toISOString()));
    }

    const insertHealth = db.prepare('INSERT INTO health_logs (id, soldier_id, recorded_date, health_category, condition_title, exempt_exercise_ids, expected_recovery_date, notes, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const h of healthLogs) {
      insertHealth.run(String(h.id), String(h.soldierId), String(h.recordedDate), String(h.healthCategory), String(h.conditionTitle), JSON.stringify(Array.isArray(h.exemptExerciseIds) ? h.exemptExerciseIds : []), String(h.expectedRecoveryDate || ''), String(h.notes || ''), String(h.recordedBy || ''), String(h.createdAt || new Date().toISOString()));
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
