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
  StandardSet,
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
      birth_date TEXT NOT NULL DEFAULT '',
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
      category TEXT NOT NULL DEFAULT 'Nội dung khác',
      unit TEXT NOT NULL CHECK(unit IN ('giay', 'phut_giay', 'lan', 'met', 'dat_khong_dat')),
      unit_label TEXT NOT NULL DEFAULT '',
      direction TEXT NOT NULL CHECK(direction IN ('lower_better', 'higher_better', 'pass_fail')),
      is_mandatory INTEGER NOT NULL DEFAULT 1,
      is_custom INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS standard_sets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS standards (
      id TEXT PRIMARY KEY,
      standard_set_id TEXT NOT NULL DEFAULT 'stdset_hoc_vien' REFERENCES standard_sets(id) ON DELETE CASCADE,
      exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      gender TEXT NOT NULL DEFAULT 'nam',
      age_group TEXT NOT NULL DEFAULT 'under_36',
      gioi_threshold REAL NOT NULL,
      kha_threshold REAL NOT NULL,
      dat_threshold REAL NOT NULL,
      UNIQUE(standard_set_id, exercise_id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      session_type TEXT NOT NULL CHECK(session_type IN ('dinh_ky', 'dot_xuat', 'tong_kiem_tra')),
      date TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'active', 'completed')),
      unit_scope TEXT NOT NULL DEFAULT 'all',
      standard_set_id TEXT NOT NULL DEFAULT 'stdset_hoc_vien',
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      is_locked INTEGER NOT NULL DEFAULT 0,
      locked_at TEXT NOT NULL DEFAULT '',
      locked_by TEXT NOT NULL DEFAULT ''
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

  ensureSessionLockColumns();
  ensureDefaultSettings();
  ensureDefaultExercisesAndStandards();
  ensureEnvCommanderIfConfigured();
}

function ensureSessionLockColumns(): void {
  const cols = db.prepare('PRAGMA table_info(sessions)').all() as Array<{name: string}>;
  const colNames = new Set(cols.map((c) => String(c.name)));
  if (!colNames.has('is_locked')) {
    db.exec('ALTER TABLE sessions ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0;');
  }
  if (!colNames.has('locked_at')) {
    db.exec("ALTER TABLE sessions ADD COLUMN locked_at TEXT NOT NULL DEFAULT '';");
  }
  if (!colNames.has('locked_by')) {
    db.exec("ALTER TABLE sessions ADD COLUMN locked_by TEXT NOT NULL DEFAULT '';");
  }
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

interface UnifiedExerciseSeed {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: Exercise['unit'];
  unitLabel: string;
  direction: Exercise['direction'];
  isMandatory: number;
  description: string;
  sortOrder: number;
  gioi: number;
  kha: number;
  dat: number;
}

const UNIFIED_EXERCISES: UnifiedExerciseSeed[] = [
  // 1. Sức nhanh
  {
    id: 'ex_100m',
    code: 'CHAY_100M',
    name: 'Chạy 100m',
    category: 'Sức nhanh',
    unit: 'giay',
    unitLabel: 'Giây',
    direction: 'lower_better',
    isMandatory: 1,
    description: 'Kiểm tra sức nhanh 100m (Giây)',
    sortOrder: 1,
    gioi: 13.3,
    kha: 13.6,
    dat: 14.0,
  },
  {
    id: 'ex_50mx2',
    code: 'CHAY_50MX2',
    name: 'Chạy 50mx2',
    category: 'Sức nhanh',
    unit: 'giay',
    unitLabel: 'Giây',
    direction: 'lower_better',
    isMandatory: 0,
    description: 'Kiểm tra sức nhanh 50m x 2 (Giây)',
    sortOrder: 2,
    gioi: 16.3,
    kha: 16.6,
    dat: 17.0,
  },
  // 2. Sức mạnh
  {
    id: 'ex_xadon',
    code: 'CO_TAY_XA_DON',
    name: 'Co tay xà đơn',
    category: 'Sức mạnh',
    unit: 'lan',
    unitLabel: 'Lần',
    direction: 'higher_better',
    isMandatory: 1,
    description: 'Co tay xà đơn đúng kỹ thuật (Lần)',
    sortOrder: 3,
    gioi: 23,
    kha: 19,
    dat: 15,
  },
  {
    id: 'ex_xakep',
    code: 'CHONG_TAY_XA_KEP',
    name: 'Chống tay xà kép',
    category: 'Sức mạnh',
    unit: 'lan',
    unitLabel: 'Lần',
    direction: 'higher_better',
    isMandatory: 0,
    description: 'Chống tay xà kép (Lần)',
    sortOrder: 4,
    gioi: 23,
    kha: 20,
    dat: 17,
  },
  {
    id: 'ex_nangta',
    code: 'NANG_TA_25KG',
    name: 'Nâng tạ 25kg',
    category: 'Sức mạnh',
    unit: 'lan',
    unitLabel: 'Lần',
    direction: 'higher_better',
    isMandatory: 0,
    description: 'Nâng tạ 25kg (Lần)',
    sortOrder: 5,
    gioi: 32,
    kha: 28,
    dat: 24,
  },
  {
    id: 'ex_nhayxa',
    code: 'NHAY_XA',
    name: 'Nhảy xa',
    category: 'Sức mạnh',
    unit: 'met',
    unitLabel: 'Mét',
    direction: 'higher_better',
    isMandatory: 0,
    description: 'Nhảy xa (Mét)',
    sortOrder: 6,
    gioi: 5.0,
    kha: 4.7,
    dat: 4.4,
  },
  {
    id: 'ex_bat3buoc',
    code: 'BAT_3_BUOC',
    name: 'Bật 3 bước chụm chân',
    category: 'Sức mạnh',
    unit: 'met',
    unitLabel: 'Mét',
    direction: 'higher_better',
    isMandatory: 0,
    description: 'Bật 3 bước chụm chân (Mét)',
    sortOrder: 7,
    gioi: 7.7,
    kha: 7.3,
    dat: 6.9,
  },
  // 3. Sức bền
  {
    id: 'ex_3000m',
    code: 'CHAY_3000M',
    name: 'Chạy vũ trang 3000m',
    category: 'Sức bền',
    unit: 'phut_giay',
    unitLabel: 'Phút',
    direction: 'lower_better',
    isMandatory: 1,
    description: 'Chạy vũ trang 3000m (Phút)',
    sortOrder: 8,
    gioi: 750,
    kha: 790,
    dat: 830,
  },
  {
    id: 'ex_3000m_thuong',
    code: 'CHAY_3000M_THUONG',
    name: 'Chạy 3000m',
    category: 'Sức bền',
    unit: 'phut_giay',
    unitLabel: 'Phút',
    direction: 'lower_better',
    isMandatory: 0,
    description: 'Chạy 3000m (Phút)',
    sortOrder: 9,
    gioi: 690,
    kha: 730,
    dat: 770,
  },
  // 4. Bài tập tổng hợp
  {
    id: 'ex_vc_100',
    code: 'VUOT_VC_100M_100M',
    name: 'Vượt v/c 100m+100m',
    category: 'Bài tập tổng hợp',
    unit: 'phut_giay',
    unitLabel: 'Giây',
    direction: 'lower_better',
    isMandatory: 0,
    description: 'Vượt vật cản 100m+100m',
    sortOrder: 10,
    gioi: 75,
    kha: 80,
    dat: 85,
  },
  {
    id: 'ex_vc_k91',
    code: 'VUOT_VC_K91',
    name: 'Vượt v/c K91',
    category: 'Bài tập tổng hợp',
    unit: 'phut_giay',
    unitLabel: 'Giây',
    direction: 'lower_better',
    isMandatory: 0,
    description: 'Vượt vật cản K91',
    sortOrder: 11,
    gioi: 53,
    kha: 58,
    dat: 63,
  },
  // 5. Bơi
  {
    id: 'ex_boi',
    code: 'BOI_TU_DO_3PHUT',
    name: 'Bơi tự do/3 phút',
    category: 'Bơi',
    unit: 'met',
    unitLabel: 'Mét',
    direction: 'higher_better',
    isMandatory: 1,
    description: 'Bơi tự do trong 3 phút (Mét)',
    sortOrder: 12,
    gioi: 100,
    kha: 80,
    dat: 60,
  },
];

interface StarterStandardSet {
  id: string;
  name: string;
  description: string;
  isDefault: number;
  sortOrder: number;
  overrides?: Record<string, {gioi: number; kha: number; dat: number}>;
}

const STARTER_STANDARD_SETS: StarterStandardSet[] = [
  {
    id: 'stdset_hoc_vien',
    name: 'Tiêu chuẩn cho Học viên sĩ quan',
    description: 'Bộ tiêu chuẩn mặc định cho học viên đào tạo sĩ quan',
    isDefault: 1,
    sortOrder: 1,
  },
  {
    id: 'stdset_chien_si',
    name: 'Tiêu chuẩn cho Chiến sĩ nghĩa vụ',
    description: 'Áp dụng cho hạ sĩ quan, chiến sĩ nghĩa vụ tại ngũ',
    isDefault: 0,
    sortOrder: 2,
    overrides: {
      ex_100m: {gioi: 13.6, kha: 14.0, dat: 14.5},
      ex_50mx2: {gioi: 16.6, kha: 17.0, dat: 17.5},
      ex_xadon: {gioi: 20, kha: 16, dat: 12},
      ex_xakep: {gioi: 20, kha: 17, dat: 14},
      ex_nangta: {gioi: 28, kha: 24, dat: 20},
      ex_nhayxa: {gioi: 4.8, kha: 4.5, dat: 4.2},
      ex_bat3buoc: {gioi: 7.4, kha: 7.0, dat: 6.6},
      ex_3000m: {gioi: 780, kha: 820, dat: 860},
      ex_3000m_thuong: {gioi: 720, kha: 760, dat: 800},
      ex_vc_100: {gioi: 78, kha: 83, dat: 88},
      ex_vc_k91: {gioi: 56, kha: 61, dat: 66},
      ex_boi: {gioi: 100, kha: 80, dat: 50},
    },
  },
  {
    id: 'stdset_sq_u36',
    name: 'Tiêu chuẩn cho Sĩ quan và QNCN dưới 36 tuổi',
    description: 'Áp dụng cho sĩ quan, quân nhân chuyên nghiệp dưới 36 tuổi',
    isDefault: 0,
    sortOrder: 3,
    overrides: {
      ex_100m: {gioi: 13.5, kha: 13.9, dat: 14.4},
      ex_50mx2: {gioi: 16.5, kha: 16.9, dat: 17.4},
      ex_xadon: {gioi: 21, kha: 17, dat: 13},
      ex_xakep: {gioi: 21, kha: 18, dat: 15},
      ex_nangta: {gioi: 30, kha: 26, dat: 22},
      ex_nhayxa: {gioi: 4.85, kha: 4.55, dat: 4.25},
      ex_bat3buoc: {gioi: 7.5, kha: 7.1, dat: 6.7},
      ex_3000m: {gioi: 770, kha: 810, dat: 850},
      ex_3000m_thuong: {gioi: 710, kha: 750, dat: 790},
      ex_vc_100: {gioi: 77, kha: 82, dat: 87},
      ex_vc_k91: {gioi: 55, kha: 60, dat: 65},
      ex_boi: {gioi: 100, kha: 80, dat: 60},
    },
  },
  {
    id: 'stdset_sq_36_45',
    name: 'Tiêu chuẩn cho Sĩ quan và QNCN từ 36 đến 45 tuổi',
    description: 'Áp dụng cho sĩ quan, quân nhân chuyên nghiệp từ 36 đến 45 tuổi',
    isDefault: 0,
    sortOrder: 4,
    overrides: {
      ex_100m: {gioi: 14.3, kha: 14.8, dat: 15.4},
      ex_50mx2: {gioi: 17.3, kha: 17.8, dat: 18.4},
      ex_xadon: {gioi: 15, kha: 12, dat: 9},
      ex_xakep: {gioi: 16, kha: 13, dat: 10},
      ex_nangta: {gioi: 24, kha: 20, dat: 16},
      ex_nhayxa: {gioi: 4.4, kha: 4.1, dat: 3.8},
      ex_bat3buoc: {gioi: 6.9, kha: 6.5, dat: 6.1},
      ex_3000m: {gioi: 840, kha: 880, dat: 930},
      ex_3000m_thuong: {gioi: 780, kha: 820, dat: 870},
      ex_vc_100: {gioi: 85, kha: 90, dat: 96},
      ex_vc_k91: {gioi: 62, kha: 68, dat: 74},
      ex_boi: {gioi: 80, kha: 60, dat: 50},
    },
  },
];

function ensureExerciseAndSessionColumns(): void {
  const exCols = db.prepare('PRAGMA table_info(exercises)').all() as Array<{name: string}>;
  const exColNames = new Set(exCols.map((c) => c.name));
  if (!exColNames.has('category')) {
    db.exec("ALTER TABLE exercises ADD COLUMN category TEXT NOT NULL DEFAULT 'Nội dung khác';");
  }
  if (!exColNames.has('unit_label')) {
    db.exec("ALTER TABLE exercises ADD COLUMN unit_label TEXT NOT NULL DEFAULT '';");
  }

  const sesCols = db.prepare('PRAGMA table_info(sessions)').all() as Array<{name: string}>;
  const sesColNames = new Set(sesCols.map((c) => c.name));
  if (!sesColNames.has('standard_set_id')) {
    db.exec("ALTER TABLE sessions ADD COLUMN standard_set_id TEXT NOT NULL DEFAULT 'stdset_hoc_vien';");
  }

  const solCols = db.prepare('PRAGMA table_info(soldiers)').all() as Array<{name: string}>;
  const solColNames = new Set(solCols.map((c) => c.name));
  if (!solColNames.has('birth_date')) {
    db.exec("ALTER TABLE soldiers ADD COLUMN birth_date TEXT NOT NULL DEFAULT '';");
  }
  // Populate realistic deterministic birth_date for existing soldiers that only have birth_year
  const missingBirthDates = db
    .prepare("SELECT id, birth_year FROM soldiers WHERE birth_date = '' OR birth_date IS NULL")
    .all() as Array<{id: string; birth_year: number}>;
  if (missingBirthDates.length > 0) {
    const updateBd = db.prepare('UPDATE soldiers SET birth_date = ? WHERE id = ?');
    missingBirthDates.forEach((row, idx) => {
      const month = String(((idx * 3 + 2) % 12) + 1).padStart(2, '0');
      const day = String(((idx * 7 + 5) % 27) + 1).padStart(2, '0');
      updateBd.run(`${row.birth_year}-${month}-${day}`, row.id);
    });
  }
}

export function ensureDefaultExercisesAndStandards(): void {
  ensureExerciseAndSessionColumns();

  const migratedV3 = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get('standards_schema_v3') as {value: string} | undefined;
  const exCount = (db.prepare('SELECT COUNT(*) as cnt FROM exercises').get() as {cnt: number}).cnt;
  const setCount = (db.prepare('SELECT COUNT(*) as cnt FROM standard_sets').get() as {cnt: number}).cnt;

  if (exCount > 0 && setCount > 0 && migratedV3?.value === '1') {
    return;
  }

  const now = new Date().toISOString();
  const stdCols = db.prepare('PRAGMA table_info(standards)').all() as Array<{name: string}>;
  const hasStandardSetId = stdCols.some((c) => c.name === 'standard_set_id');

  // Preserve any custom thresholds already stored in legacy v2 standards table before migrating schema
  const legacyByExercise = new Map<string, {gioi: number; kha: number; dat: number}>();
  if (!hasStandardSetId) {
    const legacyRows = db
      .prepare('SELECT exercise_id, gioi_threshold, kha_threshold, dat_threshold FROM standards')
      .all() as Array<Record<string, unknown>>;
    for (const r of legacyRows) {
      const exId = String(r.exercise_id);
      if (!legacyByExercise.has(exId)) {
        legacyByExercise.set(exId, {
          gioi: Number(r.gioi_threshold),
          kha: Number(r.kha_threshold),
          dat: Number(r.dat_threshold),
        });
      }
    }
  }

  db.exec('BEGIN');
  try {
    // 1. Ensure starter standard sets exist when table is empty
    const currentSetCount = (db.prepare('SELECT COUNT(*) as cnt FROM standard_sets').get() as {cnt: number}).cnt;
    if (currentSetCount === 0) {
      const insertSet = db.prepare(`
        INSERT INTO standard_sets (id, name, description, is_default, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const s of STARTER_STANDARD_SETS) {
        insertSet.run(s.id, s.name, s.description, s.isDefault, s.sortOrder, now);
      }
    }

    // 2. Rebuild legacy standards table so it is keyed by UNIQUE(standard_set_id, exercise_id)
    if (!hasStandardSetId) {
      db.exec('DROP TABLE IF EXISTS standards;');
      db.exec(`
        CREATE TABLE standards (
          id TEXT PRIMARY KEY,
          standard_set_id TEXT NOT NULL DEFAULT 'stdset_hoc_vien' REFERENCES standard_sets(id) ON DELETE CASCADE,
          exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
          gender TEXT NOT NULL DEFAULT 'nam',
          age_group TEXT NOT NULL DEFAULT 'under_36',
          gioi_threshold REAL NOT NULL,
          kha_threshold REAL NOT NULL,
          dat_threshold REAL NOT NULL,
          UNIQUE(standard_set_id, exercise_id)
        );
      `);
    }

    // 3. Remove legacy unused 'ex_batxa' if it has no stored results
    const batxaCount = db
      .prepare("SELECT COUNT(*) as cnt FROM results WHERE exercise_id = 'ex_batxa'")
      .get() as {cnt: number};
    if (batxaCount.cnt === 0) {
      db.prepare("DELETE FROM exercises WHERE id = 'ex_batxa'").run();
    }

    // 4. Upsert the 12 core exercises
    const upsertEx = db.prepare(`
      INSERT INTO exercises (id, code, name, category, unit, unit_label, direction, is_mandatory, is_custom, description, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        code = excluded.code,
        name = excluded.name,
        category = excluded.category,
        unit = excluded.unit,
        unit_label = excluded.unit_label,
        direction = excluded.direction,
        is_mandatory = excluded.is_mandatory,
        description = excluded.description,
        sort_order = excluded.sort_order
    `);
    for (const ex of UNIFIED_EXERCISES) {
      upsertEx.run(
        ex.id,
        ex.code,
        ex.name,
        ex.category,
        ex.unit,
        ex.unitLabel,
        ex.direction,
        ex.isMandatory,
        ex.description,
        ex.sortOrder
      );
    }

    // 5. Populate thresholds for every (standard_set, exercise) pair
    const allSets = db.prepare('SELECT id FROM standard_sets').all() as Array<{id: string}>;
    const allExRows = db.prepare('SELECT id FROM exercises').all() as Array<{id: string}>;
    const baseExMap = new Map(UNIFIED_EXERCISES.map((e) => [e.id, e]));
    const starterSetMap = new Map(STARTER_STANDARD_SETS.map((s) => [s.id, s]));

    const insertStd = db.prepare(`
      INSERT OR IGNORE INTO standards (id, standard_set_id, exercise_id, gender, age_group, gioi_threshold, kha_threshold, dat_threshold)
      VALUES (?, ?, ?, 'nam', 'under_36', ?, ?, ?)
    `);

    for (const setRow of allSets) {
      const starter = starterSetMap.get(setRow.id);
      for (const exRow of allExRows) {
        const base = baseExMap.get(exRow.id);
        const legacy = setRow.id === 'stdset_hoc_vien' ? legacyByExercise.get(exRow.id) : undefined;
        const override = starter?.overrides?.[exRow.id];
        const gioi = legacy?.gioi ?? override?.gioi ?? base?.gioi ?? 10;
        const kha = legacy?.kha ?? override?.kha ?? base?.kha ?? 8;
        const dat = legacy?.dat ?? override?.dat ?? base?.dat ?? 6;
        insertStd.run(`std_${setRow.id}_${exRow.id}`, setRow.id, exRow.id, gioi, kha, dat);
      }
    }

    // Convert any legacy pass/fail swimming raw values (1/0) into realistic meters (80m/40m)
    db.prepare(
      "UPDATE results SET raw_value = 80, display_value = '80m' WHERE exercise_id = 'ex_boi' AND is_exempt = 0 AND raw_value = 1"
    ).run();
    db.prepare(
      "UPDATE results SET raw_value = 40, display_value = '40m' WHERE exercise_id = 'ex_boi' AND is_exempt = 0 AND raw_value = 0"
    ).run();

    // Ensure all sessions reference an existing standard set
    const defaultSetRow =
      (db.prepare('SELECT id FROM standard_sets WHERE is_default = 1 LIMIT 1').get() as {id: string} | undefined) ||
      (db.prepare('SELECT id FROM standard_sets ORDER BY sort_order ASC LIMIT 1').get() as {id: string} | undefined);
    const defaultSetId = defaultSetRow?.id || 'stdset_hoc_vien';
    db.prepare(
      "UPDATE sessions SET standard_set_id = ? WHERE standard_set_id IS NULL OR standard_set_id = '' OR standard_set_id NOT IN (SELECT id FROM standard_sets)"
    ).run(defaultSetId);

    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('standards_schema_v2', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();
    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('standards_schema_v3', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  for (const ex of UNIFIED_EXERCISES) {
    recalculateGradesForExercise(ex.id);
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

export function seedSampleBattalionData(actorName: string, force = false): void {
  const existingUnits = db.prepare('SELECT COUNT(*) as cnt FROM units').get() as {cnt: number};
  if (!force && existingUnits.cnt > 0) return;

  ensureDefaultExercisesAndStandards();

  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    if (force) {
      db.exec('DELETE FROM results;');
      db.exec('DELETE FROM health_logs;');
      db.exec('DELETE FROM sessions;');
    }

    const upsertUnit = db.prepare(`
      INSERT INTO units (id, name, code, type, parent_id, commander_name)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        code = excluded.code,
        type = excluded.type,
        parent_id = excluded.parent_id,
        commander_name = excluded.commander_name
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

    for (const u of unitsData) upsertUnit.run(...u);

    const upsertSoldier = db.prepare(`
      INSERT INTO soldiers (
        id, code, full_name, rank, position, birth_year, birth_date, gender,
        company_id, platoon_id, height_cm, weight_kg,
        health_category, exempt_exercise_ids, health_note, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        code = excluded.code,
        full_name = excluded.full_name,
        rank = excluded.rank,
        position = excluded.position,
        birth_year = excluded.birth_year,
        birth_date = excluded.birth_date,
        gender = excluded.gender,
        company_id = excluded.company_id,
        platoon_id = excluded.platoon_id,
        height_cm = excluded.height_cm,
        weight_kg = excluded.weight_kg,
        health_category = excluded.health_category,
        exempt_exercise_ids = excluded.exempt_exercise_ids,
        health_note = excluded.health_note,
        active = 1,
        updated_at = excluded.updated_at
    `);

    const allCoreExIds = UNIFIED_EXERCISES.map((e) => e.id);

    const soldiersSeed: Array<[string, string, string, string, string, number, string, string, string, number, number, string, string[], string]> = [
      ['s_01', 'QN-101', 'Nguyễn Văn Hùng', 'Đại úy', 'Đại đội trưởng', 1989, 'nam', 'u_c1', 'u_c1_b1', 172, 68, 'loai_1', [], 'Thể lực ổn định'],
      ['s_02', 'QN-102', 'Phạm Văn Tuấn', 'Trung úy', 'Trung đội trưởng', 1995, 'nam', 'u_c1', 'u_c1_b1', 175, 70, 'loai_1', [], ''],
      ['s_03', 'QN-103', 'Lê Hoàng Nam', 'Trung sĩ', 'Tiểu đội trưởng', 2002, 'nam', 'u_c1', 'u_c1_b1', 170, 64, 'loai_1', [], ''],
      ['s_04', 'QN-104', 'Trần Quốc Bảo', 'Hạ sĩ', 'Chiến sĩ', 2004, 'nam', 'u_c1', 'u_c1_b1', 169, 62, 'loai_1', [], ''],
      ['s_05', 'QN-105', 'Đỗ Minh Quân', 'Thiếu úy', 'Trung đội trưởng', 1998, 'nam', 'u_c1', 'u_c1_b2', 174, 69, 'loai_1', [], ''],
      ['s_06', 'QN-106', 'Vũ Tiến Đạt', 'Binh nhất', 'Chiến sĩ', 2005, 'nam', 'u_c1', 'u_c1_b2', 168, 60, 'loai_1', [], 'Cần theo dõi phong độ chạy bền'],
      ['s_07', 'QN-107', 'Nguyễn Đức Anh', 'Binh nhất', 'Chiến sĩ', 2005, 'nam', 'u_c1', 'u_c1_b2', 171, 66, 'loai_2', ['ex_3000m', 'ex_3000m_thuong'], 'Căng cơ bắp chân nhẹ, tạm miễn nhóm Sức bền 3000m'],
      ['s_08', 'QN-108', 'Hoàng Văn Long', 'Trung sĩ', 'Khẩu đội trưởng', 2001, 'nam', 'u_c1', 'u_c1_b2', 173, 67, 'loai_1', [], ''],

      ['s_09', 'QN-201', 'Trần Quang Minh', 'Thượng úy', 'Đại đội trưởng', 1992, 'nam', 'u_c2', 'u_c2_b1', 173, 71, 'loai_1', [], ''],
      ['s_10', 'QN-202', 'Hoàng Hải Nam', 'Trung úy', 'Trung đội trưởng', 1996, 'nam', 'u_c2', 'u_c2_b1', 176, 72, 'loai_1', [], ''],
      ['s_11', 'QN-203', 'Đặng Công Vinh', 'Hạ sĩ', 'Tiểu đội trưởng', 2003, 'nam', 'u_c2', 'u_c2_b1', 170, 65, 'loai_1', [], ''],
      ['s_12', 'QN-204', 'Phan Thanh Tùng', 'Binh nhất', 'Chiến sĩ', 2004, 'nam', 'u_c2', 'u_c2_b1', 167, 59, 'loai_1', [], 'Cần rèn luyện bổ trợ Sức bền & Xà đơn'],
      ['s_13', 'QN-205', 'Vũ Đình Khánh', 'Thiếu úy', 'Trung đội trưởng', 1997, 'nam', 'u_c2', 'u_c2_b2', 171, 66, 'loai_1', [], ''],
      ['s_14', 'QN-206', 'Lương Văn Hải', 'Binh nhất', 'Chiến sĩ', 2005, 'nam', 'u_c2', 'u_c2_b2', 172, 64, 'loai_1', [], 'Phong độ giảm nhẹ trong tháng 12'],
      ['s_15', 'QN-207', 'Nguyễn Thị Mai', 'Thượng úy QNCN', 'Y sĩ đơn vị', 1993, 'nu', 'u_c2', 'u_c2_b2', 162, 54, 'loai_1', [], ''],
      ['s_16', 'QN-208', 'Bùi Minh Hiếu', 'Hạ sĩ', 'Chiến sĩ', 2004, 'nam', 'u_c2', 'u_c2_b2', 169, 63, 'tam_mien', allCoreExIds, 'Chấn thương dây chằng cổ chân trái đang phục hồi'],

      ['s_17', 'QN-301', 'Lê Đức Thắng', 'Đại úy', 'Đại đội trưởng', 1984, 'nam', 'u_c3', 'u_c3_b1', 171, 70, 'loai_1', [], 'Kinh nghiệm rèn luyện đều'],
      ['s_18', 'QN-302', 'Bùi Quốc Anh', 'Trung úy', 'Trung đội trưởng', 1995, 'nam', 'u_c3', 'u_c3_b1', 175, 73, 'loai_1', [], ''],
      ['s_19', 'QN-303', 'Tạ Văn Cường', 'Trung sĩ', 'Khẩu đội trưởng', 2002, 'nam', 'u_c3', 'u_c3_b1', 174, 71, 'loai_1', [], ''],
      ['s_20', 'QN-304', 'Mai Xuân Trường', 'Binh nhất', 'Pháo thủ', 2004, 'nam', 'u_c3', 'u_c3_b1', 172, 67, 'loai_1', [], ''],
      ['s_21', 'QN-305', 'Ngô Văn Thành', 'Thiếu úy', 'Trung đội trưởng', 1999, 'nam', 'u_c3', 'u_c3_b2', 173, 68, 'loai_1', [], ''],
      ['s_22', 'QN-306', 'Đinh Quang Huy', 'Hạ sĩ', 'Pháo thủ', 2003, 'nam', 'u_c3', 'u_c3_b2', 170, 65, 'loai_1', [], 'Cần củng cố sức mạnh & vượt vật cản'],
      ['s_23', 'QN-307', 'Trịnh Văn Kiên', 'Thiếu tá QNCN', 'Nhân viên kỹ thuật', 1980, 'nam', 'u_c3', 'u_c3_b2', 168, 66, 'loai_2', [], 'Rèn luyện duy trì sức khỏe'],
      ['s_24', 'QN-308', 'Phùng Đức Mạnh', 'Binh nhất', 'Chiến sĩ', 2005, 'nam', 'u_c3', 'u_c3_b2', 171, 63, 'loai_1', [], 'Tiến bộ vượt bậc qua các đợt kiểm tra'],
    ];

    soldiersSeed.forEach((s, idx) => {
      const month = String(((idx * 3 + 2) % 12) + 1).padStart(2, '0');
      const day = String(((idx * 7 + 5) % 27) + 1).padStart(2, '0');
      const birthDate = `${s[5]}-${month}-${day}`;
      upsertSoldier.run(
        s[0], s[1], s[2], s[3], s[4], s[5], birthDate, s[6],
        s[7], s[8], s[9], s[10], s[11], JSON.stringify(s[12]), s[13], now, now
      );
    });

    // Resolve available standard set IDs safely
    const allSets = getAllStandardSets();
    const setIds = new Set(allSets.map((s) => s.id));
    const defaultSetId = getDefaultStandardSetId();
    const pickSet = (preferred: string) => (setIds.has(preferred) ? preferred : defaultSetId);

    const setHocVien = pickSet('stdset_hoc_vien');
    const setChienSi = pickSet('stdset_chien_si');
    const setSqU36 = pickSet('stdset_sq_u36');
    const setSq3645 = pickSet('stdset_sq_36_45');

    // 6 Sessions: 5 scored across multiple months/rounds/standard sets + 1 scheduled blank session
    const insertSession = db.prepare(`
      INSERT INTO sessions (id, title, session_type, date, location, status, unit_scope, standard_set_id, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const sessionsMeta: Array<{
      id: string;
      title: string;
      type: 'dinh_ky' | 'dot_xuat' | 'tong_kiem_tra';
      date: string;
      location: string;
      status: 'scheduled' | 'active' | 'completed';
      standardSetId: string;
      notes: string;
      stepIndex: number; // -1 means scheduled/unscored
    }> = [
      {
        id: 'ses_t10_1',
        title: 'Kiểm tra thể lực định kỳ Tháng 10/2026 — Lần 1',
        type: 'dinh_ky',
        date: '2026-10-16',
        location: 'Sân vận động & Bãi vượt vật cản Tiểu đoàn 1',
        status: 'completed',
        standardSetId: setChienSi,
        notes: 'Kiểm tra đủ 12 nội dung theo 5 nhóm tiêu chuẩn giai đoạn huấn luyện tháng 10',
        stepIndex: 0,
      },
      {
        id: 'ses_t11_1',
        title: 'Kiểm tra thể lực định kỳ Tháng 11/2026 — Lần 1',
        type: 'dinh_ky',
        date: '2026-11-06',
        location: 'Thao trường tổng hợp & Hồ bơi Trung đoàn',
        status: 'completed',
        standardSetId: setHocVien,
        notes: 'Đợt kiểm tra định kỳ lần 1 tháng 11 áp dụng bộ tiêu chuẩn Học viên sĩ quan',
        stepIndex: 1,
      },
      {
        id: 'ses_t11_2',
        title: 'Kiểm tra thể lực định kỳ Tháng 11/2026 — Lần 2',
        type: 'dinh_ky',
        date: '2026-11-24',
        location: 'Thao trường tổng hợp & Bãi K91',
        status: 'completed',
        standardSetId: setHocVien,
        notes: 'Đợt kiểm tra định kỳ lần 2 tháng 11 đánh giá tiến bộ sau 2 tuần rèn luyện',
        stepIndex: 2,
      },
      {
        id: 'ses_t12_1',
        title: 'Kiểm tra thể lực định kỳ Tháng 12/2026 — Lần 1',
        type: 'dinh_ky',
        date: '2026-12-04',
        location: 'Sân vận động & Thao trường tổng hợp Tiểu đoàn 1',
        status: 'completed',
        standardSetId: setHocVien,
        notes: 'Kiểm tra định kỳ đầu tháng 12 chuẩn bị tổng kết huấn luyện năm 2026',
        stepIndex: 3,
      },
      {
        id: 'ses_t12_2',
        title: 'Kiểm tra thể lực định kỳ Tháng 12/2026 — Lần 2',
        type: 'dinh_ky',
        date: '2026-12-12',
        location: 'Thao trường tổng hợp & Bãi vượt vật cản K91',
        status: 'active',
        standardSetId: setSqU36,
        notes: 'Đợt kiểm tra định kỳ lần 2 tháng 12 đang mở nhập điểm nhanh cho toàn đơn vị',
        stepIndex: 4,
      },
      {
        id: 'ses_t01_2027',
        title: 'Tổng kiểm tra Thể lực Đầu năm 2027',
        type: 'tong_kiem_tra',
        date: '2027-01-18',
        location: 'Thao trường tổng hợp Tiểu đoàn 1',
        status: 'scheduled',
        standardSetId: setSq3645,
        notes: 'Đợt kiểm tra dự kiến đầu năm mới — sẵn sàng nhập điểm mới cho toàn quân số',
        stepIndex: -1,
      },
    ];

    for (const s of sessionsMeta) {
      insertSession.run(
        s.id,
        s.title,
        s.type,
        s.date,
        s.location,
        s.status,
        'all',
        s.standardSetId,
        s.notes,
        actorName,
        now
      );
    }

    const exercises = getAllExercises();
    const standards = getAllStandards();
    const soldiers = getAllSoldiers();

    const insertResult = db.prepare(`
      INSERT INTO results (id, session_id, soldier_id, exercise_id, raw_value, display_value, grade, is_exempt, note, recorded_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // 12-exercise base performance profiles (at latest step = 4) + progression trend
    // Order: [100m, 50mx2, xadon, xakep, nangta, nhayxa, bat3buoc, 3000m_vt, 3000m_th, vc_100, vc_k91, boi]
    type TrendKind = 'rising' | 'steady_high' | 'steady_mid' | 'declining' | 'mixed' | 'remedial' | 'comeback';
    interface SoldierProfile {
      trend: TrendKind;
      vals: Record<string, number>;
    }

    const soldierProfiles: Record<string, SoldierProfile> = {
      // Đại đội 1
      s_01: {
        trend: 'rising',
        vals: {
          ex_100m: 13.4, ex_50mx2: 16.4, ex_xadon: 21, ex_xakep: 21, ex_nangta: 30,
          ex_nhayxa: 4.85, ex_bat3buoc: 7.45, ex_3000m: 775, ex_3000m_thuong: 715,
          ex_vc_100: 78, ex_vc_k91: 56, ex_boi: 90,
        },
      },
      s_02: {
        trend: 'steady_high',
        vals: {
          ex_100m: 13.0, ex_50mx2: 16.0, ex_xadon: 25, ex_xakep: 25, ex_nangta: 35,
          ex_nhayxa: 5.15, ex_bat3buoc: 7.90, ex_3000m: 735, ex_3000m_thuong: 675,
          ex_vc_100: 73, ex_vc_k91: 51, ex_boi: 110,
        },
      },
      s_03: {
        trend: 'rising',
        vals: {
          ex_100m: 13.2, ex_50mx2: 16.2, ex_xadon: 24, ex_xakep: 23, ex_nangta: 33,
          ex_nhayxa: 5.05, ex_bat3buoc: 7.75, ex_3000m: 745, ex_3000m_thuong: 685,
          ex_vc_100: 74, ex_vc_k91: 52, ex_boi: 105,
        },
      },
      s_04: {
        trend: 'rising',
        vals: {
          ex_100m: 13.5, ex_50mx2: 16.5, ex_xadon: 20, ex_xakep: 20, ex_nangta: 29,
          ex_nhayxa: 4.78, ex_bat3buoc: 7.38, ex_3000m: 782, ex_3000m_thuong: 722,
          ex_vc_100: 79, ex_vc_k91: 57, ex_boi: 85,
        },
      },
      s_05: {
        trend: 'steady_high',
        vals: {
          ex_100m: 13.1, ex_50mx2: 16.1, ex_xadon: 24, ex_xakep: 24, ex_nangta: 34,
          ex_nhayxa: 5.10, ex_bat3buoc: 7.82, ex_3000m: 742, ex_3000m_thuong: 682,
          ex_vc_100: 74, ex_vc_k91: 52, ex_boi: 105,
        },
      },
      s_06: {
        trend: 'declining',
        vals: {
          ex_100m: 13.9, ex_50mx2: 16.9, ex_xadon: 16, ex_xakep: 17, ex_nangta: 25,
          ex_nhayxa: 4.48, ex_bat3buoc: 7.02, ex_3000m: 825, ex_3000m_thuong: 765,
          ex_vc_100: 84, ex_vc_k91: 62, ex_boi: 65,
        },
      },
      s_07: {
        trend: 'steady_mid',
        vals: {
          ex_100m: 13.6, ex_50mx2: 16.6, ex_xadon: 18, ex_xakep: 19, ex_nangta: 27,
          ex_nhayxa: 4.65, ex_bat3buoc: 7.22, ex_3000m: 810, ex_3000m_thuong: 750,
          ex_vc_100: 81, ex_vc_k91: 59, ex_boi: 80,
        },
      },
      s_08: {
        trend: 'rising',
        vals: {
          ex_100m: 13.3, ex_50mx2: 16.3, ex_xadon: 22, ex_xakep: 22, ex_nangta: 31,
          ex_nhayxa: 4.95, ex_bat3buoc: 7.62, ex_3000m: 762, ex_3000m_thuong: 702,
          ex_vc_100: 76, ex_vc_k91: 54, ex_boi: 95,
        },
      },

      // Đại đội 2
      s_09: {
        trend: 'rising',
        vals: {
          ex_100m: 13.2, ex_50mx2: 16.2, ex_xadon: 23, ex_xakep: 23, ex_nangta: 32,
          ex_nhayxa: 5.02, ex_bat3buoc: 7.72, ex_3000m: 748, ex_3000m_thuong: 688,
          ex_vc_100: 75, ex_vc_k91: 53, ex_boi: 100,
        },
      },
      s_10: {
        trend: 'steady_high',
        vals: {
          ex_100m: 12.9, ex_50mx2: 15.9, ex_xadon: 26, ex_xakep: 26, ex_nangta: 36,
          ex_nhayxa: 5.22, ex_bat3buoc: 7.98, ex_3000m: 728, ex_3000m_thuong: 668,
          ex_vc_100: 72, ex_vc_k91: 50, ex_boi: 115,
        },
      },
      s_11: {
        trend: 'rising',
        vals: {
          ex_100m: 13.4, ex_50mx2: 16.4, ex_xadon: 21, ex_xakep: 21, ex_nangta: 30,
          ex_nhayxa: 4.86, ex_bat3buoc: 7.48, ex_3000m: 774, ex_3000m_thuong: 714,
          ex_vc_100: 78, ex_vc_k91: 56, ex_boi: 90,
        },
      },
      s_12: {
        trend: 'remedial',
        vals: {
          ex_100m: 14.5, ex_50mx2: 17.5, ex_xadon: 12, ex_xakep: 14, ex_nangta: 21,
          ex_nhayxa: 4.20, ex_bat3buoc: 6.65, ex_3000m: 868, ex_3000m_thuong: 808,
          ex_vc_100: 89, ex_vc_k91: 67, ex_boi: 55,
        },
      },
      s_13: {
        trend: 'rising',
        vals: {
          ex_100m: 13.4, ex_50mx2: 16.5, ex_xadon: 20, ex_xakep: 21, ex_nangta: 29,
          ex_nhayxa: 4.82, ex_bat3buoc: 7.42, ex_3000m: 778, ex_3000m_thuong: 718,
          ex_vc_100: 78, ex_vc_k91: 56, ex_boi: 85,
        },
      },
      s_14: {
        trend: 'declining',
        vals: {
          ex_100m: 13.9, ex_50mx2: 16.9, ex_xadon: 16, ex_xakep: 18, ex_nangta: 26,
          ex_nhayxa: 4.52, ex_bat3buoc: 7.05, ex_3000m: 822, ex_3000m_thuong: 762,
          ex_vc_100: 83, ex_vc_k91: 61, ex_boi: 70,
        },
      },
      s_15: {
        trend: 'mixed',
        vals: {
          ex_100m: 13.8, ex_50mx2: 16.8, ex_xadon: 17, ex_xakep: 18, ex_nangta: 26,
          ex_nhayxa: 4.58, ex_bat3buoc: 7.12, ex_3000m: 805, ex_3000m_thuong: 745,
          ex_vc_100: 82, ex_vc_k91: 60, ex_boi: 80,
        },
      },
      s_16: {
        trend: 'steady_mid',
        vals: {
          ex_100m: 13.6, ex_50mx2: 16.6, ex_xadon: 19, ex_xakep: 20, ex_nangta: 28,
          ex_nhayxa: 4.72, ex_bat3buoc: 7.32, ex_3000m: 790, ex_3000m_thuong: 730,
          ex_vc_100: 80, ex_vc_k91: 58, ex_boi: 80,
        },
      },

      // Đại đội 3
      s_17: {
        trend: 'mixed',
        vals: {
          ex_100m: 13.7, ex_50mx2: 16.7, ex_xadon: 18, ex_xakep: 19, ex_nangta: 28,
          ex_nhayxa: 4.66, ex_bat3buoc: 7.24, ex_3000m: 800, ex_3000m_thuong: 740,
          ex_vc_100: 81, ex_vc_k91: 59, ex_boi: 85,
        },
      },
      s_18: {
        trend: 'steady_high',
        vals: {
          ex_100m: 13.1, ex_50mx2: 16.1, ex_xadon: 24, ex_xakep: 24, ex_nangta: 34,
          ex_nhayxa: 5.08, ex_bat3buoc: 7.80, ex_3000m: 744, ex_3000m_thuong: 684,
          ex_vc_100: 74, ex_vc_k91: 52, ex_boi: 105,
        },
      },
      s_19: {
        trend: 'rising',
        vals: {
          ex_100m: 13.2, ex_50mx2: 16.2, ex_xadon: 23, ex_xakep: 24, ex_nangta: 33,
          ex_nhayxa: 5.04, ex_bat3buoc: 7.74, ex_3000m: 748, ex_3000m_thuong: 688,
          ex_vc_100: 75, ex_vc_k91: 53, ex_boi: 100,
        },
      },
      s_20: {
        trend: 'rising',
        vals: {
          ex_100m: 13.5, ex_50mx2: 16.5, ex_xadon: 20, ex_xakep: 20, ex_nangta: 29,
          ex_nhayxa: 4.76, ex_bat3buoc: 7.36, ex_3000m: 785, ex_3000m_thuong: 725,
          ex_vc_100: 79, ex_vc_k91: 57, ex_boi: 85,
        },
      },
      s_21: {
        trend: 'rising',
        vals: {
          ex_100m: 13.4, ex_50mx2: 16.4, ex_xadon: 21, ex_xakep: 21, ex_nangta: 30,
          ex_nhayxa: 4.88, ex_bat3buoc: 7.50, ex_3000m: 772, ex_3000m_thuong: 712,
          ex_vc_100: 77, ex_vc_k91: 55, ex_boi: 90,
        },
      },
      s_22: {
        trend: 'declining',
        vals: {
          ex_100m: 14.0, ex_50mx2: 17.0, ex_xadon: 15, ex_xakep: 17, ex_nangta: 24,
          ex_nhayxa: 4.42, ex_bat3buoc: 6.95, ex_3000m: 832, ex_3000m_thuong: 772,
          ex_vc_100: 85, ex_vc_k91: 63, ex_boi: 65,
        },
      },
      s_23: {
        trend: 'steady_mid',
        vals: {
          ex_100m: 14.1, ex_50mx2: 17.1, ex_xadon: 15, ex_xakep: 16, ex_nangta: 24,
          ex_nhayxa: 4.38, ex_bat3buoc: 6.88, ex_3000m: 835, ex_3000m_thuong: 775,
          ex_vc_100: 85, ex_vc_k91: 63, ex_boi: 65,
        },
      },
      s_24: {
        trend: 'comeback',
        vals: {
          ex_100m: 13.5, ex_50mx2: 16.5, ex_xadon: 19, ex_xakep: 20, ex_nangta: 28,
          ex_nhayxa: 4.72, ex_bat3buoc: 7.34, ex_3000m: 788, ex_3000m_thuong: 728,
          ex_vc_100: 79, ex_vc_k91: 57, ex_boi: 85,
        },
      },
    };

    // Per-step deltas (each step represents how much better/worse earlier sessions were relative to step 4)
    const unitStepDelta: Record<string, number> = {
      ex_100m: 0.15,
      ex_50mx2: 0.15,
      ex_xadon: 1,
      ex_xakep: 1,
      ex_nangta: 1,
      ex_nhayxa: 0.08,
      ex_bat3buoc: 0.1,
      ex_3000m: 10,
      ex_3000m_thuong: 10,
      ex_vc_100: 1.5,
      ex_vc_k91: 1.2,
      ex_boi: 5,
    };

    const computeSessionValue = (
      ex: Exercise,
      baseVal: number,
      trend: TrendKind,
      stepIndex: number
    ): number => {
      // stepsFromLatest goes 4 (Oct) -> 3 (Nov 1) -> 2 (Nov 2) -> 1 (Dec 1) -> 0 (Dec 2)
      const back = 4 - stepIndex;
      const step = unitStepDelta[ex.id] ?? 1;
      const isLowerBetter = ex.direction === 'lower_better';
      // signedFactor > 0 means worse than latest, < 0 means better than latest
      let signedFactor = 0;

      if (trend === 'rising') {
        signedFactor = back * 0.65;
      } else if (trend === 'comeback') {
        signedFactor = back * 1.15;
      } else if (trend === 'steady_high') {
        signedFactor = back === 0 ? 0 : back * 0.25;
      } else if (trend === 'steady_mid') {
        signedFactor = (stepIndex % 2 === 0 ? 0 : 0.25);
      } else if (trend === 'declining') {
        // Earlier sessions were BETTER than latest
        signedFactor = -back * 0.7;
      } else if (trend === 'mixed') {
        // Improve on Sức mạnh & Bơi, dip on Sức nhanh & Bài tập tổng hợp
        const improveCat = ex.category === 'Sức mạnh' || ex.category === 'Bơi';
        signedFactor = improveCat ? back * 0.55 : -back * 0.55;
      } else if (trend === 'remedial') {
        // Slightly worse earlier, minor uptick lately, still below threshold
        signedFactor = back * 0.2;
      }

      const raw = isLowerBetter
        ? baseVal + signedFactor * step
        : baseVal - signedFactor * step;

      if (ex.unit === 'giay') return Math.max(10, Math.round(raw * 10) / 10);
      if (ex.unit === 'phut_giay') return Math.max(30, Math.round(raw));
      if (ex.unit === 'lan') return Math.max(1, Math.round(raw));
      if (ex.unit === 'met') {
        if (ex.id === 'ex_boi') return Math.max(20, Math.round(raw / 5) * 5);
        return Math.max(1, Math.round(raw * 100) / 100);
      }
      return Math.round(raw * 10) / 10;
    };

    const scoredSessions = sessionsMeta.filter((s) => s.stepIndex >= 0);

    for (const soldier of soldiers) {
      const profile = soldierProfiles[soldier.id];
      if (!profile) continue;
      const ageGroup = getAgeGroup(soldier.birthYear);

      for (const ses of scoredSessions) {
        const isDecSession = ses.date.startsWith('2026-12');

        for (const ex of exercises) {
          const baseVal = profile.vals[ex.id];
          if (baseVal === undefined) continue;

          // Realistic medical exemptions taking effect from late Nov / Dec 2026:
          // - s_16 injured on 2026-11-28 -> exempt in all Dec sessions
          // - s_07 mild calf strain on 2026-12-01 -> exempt on 3000m exercises in Dec sessions
          const isExempt =
            isDecSession &&
            (soldier.healthCategory === 'tam_mien' || soldier.exemptExerciseIds.includes(ex.id));

          const rawVal = isExempt
            ? null
            : computeSessionValue(ex, baseVal, profile.trend, ses.stepIndex);
          const std = findStandard(standards, ex.id, ses.standardSetId);
          const grade = evaluateExerciseGrade(rawVal, ex, std, isExempt, ageGroup);
          const display = isExempt ? 'Miễn' : formatMeasurementValue(rawVal, ex.unit);

          insertResult.run(
            generateId('res'),
            ses.id,
            soldier.id,
            ex.id,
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

    // Seed 2 realistic health logs aligned with Dec exemptions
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
      JSON.stringify(allCoreExIds),
      '2026-12-28',
      'Quân y Tiểu đoàn chỉ định nghỉ tập cường độ cao 30 ngày, tạm miễn kiểm tra các đợt tháng 12.',
      'Thượng úy QNCN Nguyễn Thị Mai',
      now
    );
    insertHealth.run(
      generateId('hl'),
      's_07',
      '2026-12-01',
      'loai_2',
      'Căng cơ bắp chân phải mức độ nhẹ',
      JSON.stringify(['ex_3000m', 'ex_3000m_thuong']),
      '2026-12-20',
      'Tạm miễn nhóm Sức bền (Chạy vũ trang 3000m & Chạy 3000m); vẫn tham gia đủ các nội dung còn lại.',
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
    birthDate: String(r.birth_date || ''),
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
    category: String(r.category || 'Nội dung khác'),
    unit: r.unit as Exercise['unit'],
    unitLabel: String(r.unit_label || ''),
    direction: r.direction as Exercise['direction'],
    isMandatory: Boolean(r.is_mandatory),
    isCustom: Boolean(r.is_custom),
    description: String(r.description || ''),
    sortOrder: Number(r.sort_order || 0),
  }));
}

export function getAllStandardSets(): StandardSet[] {
  const rows = db
    .prepare('SELECT * FROM standard_sets ORDER BY is_default DESC, sort_order ASC, created_at ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description || ''),
    isDefault: Boolean(r.is_default),
    sortOrder: Number(r.sort_order || 0),
    createdAt: String(r.created_at || ''),
  }));
}

export function getDefaultStandardSetId(): string {
  const row =
    (db.prepare('SELECT id FROM standard_sets WHERE is_default = 1 LIMIT 1').get() as {id: string} | undefined) ||
    (db.prepare('SELECT id FROM standard_sets ORDER BY sort_order ASC LIMIT 1').get() as {id: string} | undefined);
  return row?.id || 'stdset_hoc_vien';
}

export function getAllStandards(): FitnessStandard[] {
  const rows = db.prepare('SELECT * FROM standards').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    standardSetId: String(r.standard_set_id || 'stdset_hoc_vien'),
    exerciseId: String(r.exercise_id),
    gender: (r.gender as FitnessStandard['gender']) || 'nam',
    ageGroup: (r.age_group as FitnessStandard['ageGroup']) || 'under_36',
    gioiThreshold: Number(r.gioi_threshold),
    khaThreshold: Number(r.kha_threshold),
    datThreshold: Number(r.dat_threshold),
  }));
}

export function getAllSessions(): TestSession[] {
  const defaultSetId = getDefaultStandardSetId();
  const rows = db.prepare('SELECT * FROM sessions ORDER BY date DESC, created_at DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    sessionType: r.session_type as TestSession['sessionType'],
    date: String(r.date),
    location: String(r.location || ''),
    status: r.status as TestSession['status'],
    unitScope: String(r.unit_scope || 'all'),
    standardSetId: r.standard_set_id ? String(r.standard_set_id) : defaultSetId,
    notes: String(r.notes || ''),
    createdBy: String(r.created_by || ''),
    createdAt: String(r.created_at),
    isLocked: Number(r.is_locked || 0) === 1,
    lockedAt: String(r.locked_at || ''),
    lockedBy: String(r.locked_by || ''),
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
    standardSets: getAllStandardSets(),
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
 * Re-evaluates stored results for an exercise (optionally scoped to a specific standard set).
 */
export function recalculateGradesForExercise(exerciseId: string, standardSetId?: string): void {
  const exercises = getAllExercises();
  const ex = exercises.find((e) => e.id === exerciseId);
  if (!ex) return;
  const standards = getAllStandards();
  const defaultSetId = getDefaultStandardSetId();
  const soldiersMap = new Map(getAllSoldiers().map((s) => [s.id, s]));
  const sessionsMap = new Map(getAllSessions().map((s) => [s.id, s]));

  const rows = db
    .prepare('SELECT id, session_id, soldier_id, raw_value, is_exempt FROM results WHERE exercise_id = ?')
    .all(exerciseId) as Array<Record<string, unknown>>;
  const updateStmt = db.prepare('UPDATE results SET grade = ?, display_value = ? WHERE id = ?');

  db.exec('BEGIN');
  try {
    for (const row of rows) {
      const soldier = soldiersMap.get(String(row.soldier_id));
      if (!soldier) continue;
      const ses = sessionsMap.get(String(row.session_id));
      const sesSetId = ses?.standardSetId || defaultSetId;
      if (standardSetId && sesSetId !== standardSetId) continue;

      const ageGroup = getAgeGroup(soldier.birthYear);
      const isExempt = Boolean(row.is_exempt);
      const rawVal = row.raw_value !== null && row.raw_value !== undefined ? Number(row.raw_value) : null;
      const std = findStandard(standards, exerciseId, sesSetId);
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

/**
 * Re-evaluates all stored results inside a session when its applied standard set changes.
 */
export function recalculateGradesForSession(sessionId: string): void {
  const ses = getAllSessions().find((s) => s.id === sessionId);
  if (!ses) return;
  const exercisesMap = new Map(getAllExercises().map((e) => [e.id, e]));
  const standards = getAllStandards();
  const soldiersMap = new Map(getAllSoldiers().map((s) => [s.id, s]));

  const rows = db
    .prepare('SELECT id, soldier_id, exercise_id, raw_value, is_exempt FROM results WHERE session_id = ?')
    .all(sessionId) as Array<Record<string, unknown>>;
  const updateStmt = db.prepare('UPDATE results SET grade = ?, display_value = ? WHERE id = ?');

  db.exec('BEGIN');
  try {
    for (const row of rows) {
      const soldier = soldiersMap.get(String(row.soldier_id));
      const ex = exercisesMap.get(String(row.exercise_id));
      if (!soldier || !ex) continue;
      const ageGroup = getAgeGroup(soldier.birthYear);
      const isExempt = Boolean(row.is_exempt);
      const rawVal = row.raw_value !== null && row.raw_value !== undefined ? Number(row.raw_value) : null;
      const std = findStandard(standards, ex.id, ses.standardSetId);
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
    standardSets: getAllStandardSets(),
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
  const standardSets = Array.isArray(payload.standardSets) ? (payload.standardSets as StandardSet[]) : [];
  const standards = Array.isArray(payload.standards) ? (payload.standards as FitnessStandard[]) : [];
  const sessions = Array.isArray(payload.sessions) ? (payload.sessions as TestSession[]) : [];
  const results = Array.isArray(payload.results) ? (payload.results as TestResult[]) : [];
  const healthLogs = Array.isArray(payload.healthLogs) ? (payload.healthLogs as HealthLog[]) : [];
  const settings = (payload.settings || {}) as Partial<SystemSettings>;
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM results;');
    db.exec('DELETE FROM health_logs;');
    db.exec('DELETE FROM sessions;');
    db.exec('DELETE FROM standards;');
    db.exec('DELETE FROM standard_sets;');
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
      INSERT INTO soldiers (id, code, full_name, rank, position, birth_year, birth_date, gender, company_id, platoon_id, height_cm, weight_kg, health_category, exempt_exercise_ids, health_note, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    for (const s of soldiers) {
      insertSoldier.run(
        String(s.id), String(s.code), String(s.fullName), String(s.rank), String(s.position || ''),
        Number(s.birthYear), String(s.birthDate || ''), s.gender === 'nu' ? 'nu' : 'nam', String(s.companyId),
        s.platoonId ? String(s.platoonId) : null, s.heightCm ?? null, s.weightKg ?? null,
        String(s.healthCategory || 'loai_1'), JSON.stringify(Array.isArray(s.exemptExerciseIds) ? s.exemptExerciseIds : []),
        String(s.healthNote || ''), String(s.createdAt || now), String(s.updatedAt || now)
      );
    }

    const insertEx = db.prepare('INSERT INTO exercises (id, code, name, category, unit, unit_label, direction, is_mandatory, is_custom, description, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const e of exercises) {
      insertEx.run(
        String(e.id),
        String(e.code),
        String(e.name),
        String(e.category || 'Nội dung khác'),
        String(e.unit),
        String(e.unitLabel || ''),
        String(e.direction),
        e.isMandatory ? 1 : 0,
        e.isCustom ? 1 : 0,
        String(e.description || ''),
        Number(e.sortOrder || 0)
      );
    }

    const insertSet = db.prepare('INSERT INTO standard_sets (id, name, description, is_default, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)');
    const setsToInsert: StandardSet[] =
      standardSets.length > 0
        ? standardSets
        : [
            {
              id: 'stdset_hoc_vien',
              name: 'Tiêu chuẩn mặc định',
              description: '',
              isDefault: true,
              sortOrder: 1,
              createdAt: now,
            },
          ];
    for (const s of setsToInsert) {
      insertSet.run(
        String(s.id),
        String(s.name),
        String(s.description || ''),
        s.isDefault ? 1 : 0,
        Number(s.sortOrder || 0),
        String(s.createdAt || now)
      );
    }
    const fallbackSetId = setsToInsert.find((s) => s.isDefault)?.id || setsToInsert[0].id;

    const insertStd = db.prepare(
      'INSERT OR REPLACE INTO standards (id, standard_set_id, exercise_id, gender, age_group, gioi_threshold, kha_threshold, dat_threshold) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const st of standards) {
      const setId = st.standardSetId ? String(st.standardSetId) : fallbackSetId;
      insertStd.run(
        String(st.id),
        setId,
        String(st.exerciseId),
        String(st.gender || 'nam'),
        String(st.ageGroup || 'under_36'),
        Number(st.gioiThreshold),
        Number(st.khaThreshold),
        Number(st.datThreshold)
      );
    }

    const insertSes = db.prepare(
      'INSERT INTO sessions (id, title, session_type, date, location, status, unit_scope, standard_set_id, notes, created_by, created_at, is_locked, locked_at, locked_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const ses of sessions) {
      insertSes.run(
        String(ses.id),
        String(ses.title),
        String(ses.sessionType),
        String(ses.date),
        String(ses.location || ''),
        String(ses.status || 'scheduled'),
        String(ses.unitScope || 'all'),
        ses.standardSetId ? String(ses.standardSetId) : fallbackSetId,
        String(ses.notes || ''),
        String(ses.createdBy || ''),
        String(ses.createdAt || now),
        ses.isLocked ? 1 : 0,
        String(ses.lockedAt || ''),
        String(ses.lockedBy || '')
      );
    }

    const insertRes = db.prepare('INSERT INTO results (id, session_id, soldier_id, exercise_id, raw_value, display_value, grade, is_exempt, note, recorded_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const r of results) {
      insertRes.run(String(r.id), String(r.sessionId), String(r.soldierId), String(r.exerciseId), r.rawValue ?? null, String(r.displayValue || ''), String(r.grade || 'chua_nhap'), r.isExempt ? 1 : 0, String(r.note || ''), String(r.recordedBy || ''), String(r.updatedAt || now));
    }

    const insertHealth = db.prepare('INSERT INTO health_logs (id, soldier_id, recorded_date, health_category, condition_title, exempt_exercise_ids, expected_recovery_date, notes, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const h of healthLogs) {
      insertHealth.run(String(h.id), String(h.soldierId), String(h.recordedDate), String(h.healthCategory), String(h.conditionTitle), JSON.stringify(Array.isArray(h.exemptExerciseIds) ? h.exemptExerciseIds : []), String(h.expectedRecoveryDate || ''), String(h.notes || ''), String(h.recordedBy || ''), String(h.createdAt || now));
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
