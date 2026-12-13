export type UserRole = 'commander' | 'officer' | 'viewer';

export type Gender = 'nam' | 'nu';

export type AgeGroup = 'under_36' | '36_40' | '41_45' | 'over_45';

export type HealthCategory = 'loai_1' | 'loai_2' | 'loai_3' | 'tam_mien';

export type MeasurementUnit = 'giay' | 'phut_giay' | 'lan' | 'met' | 'dat_khong_dat';

export type ScoreDirection = 'lower_better' | 'higher_better' | 'pass_fail';

export type GradeLevel = 'gioi' | 'kha' | 'dat' | 'khong_dat' | 'mien' | 'chua_nhap';

export type SessionStatus = 'scheduled' | 'active' | 'completed';

export type AppTheme = 'light' | 'dark' | 'sunlight';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  rank: string;
  role: UserRole;
  companyId: string | null;
  createdAt: string;
}

export interface Unit {
  id: string;
  name: string;
  code: string;
  type: 'company' | 'platoon';
  parentId: string | null;
  commanderName: string;
}

export interface Soldier {
  id: string;
  code: string;
  fullName: string;
  rank: string;
  position: string;
  birthYear: number;
  birthDate: string;
  gender: Gender;
  companyId: string;
  platoonId: string | null;
  heightCm: number | null;
  weightKg: number | null;
  healthCategory: HealthCategory;
  exemptExerciseIds: string[];
  healthNote: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Exercise {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: MeasurementUnit;
  unitLabel: string;
  direction: ScoreDirection;
  isMandatory: boolean;
  isCustom: boolean;
  description: string;
  sortOrder: number;
}

export interface StandardSet {
  id: string;
  name: string;
  description: string;
  isDefault: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface FitnessStandard {
  id: string;
  standardSetId: string;
  exerciseId: string;
  gender: Gender;
  ageGroup: AgeGroup;
  gioiThreshold: number;
  khaThreshold: number;
  datThreshold: number;
}

export interface TestSession {
  id: string;
  title: string;
  sessionType: 'dinh_ky' | 'dot_xuat' | 'tong_kiem_tra';
  date: string;
  location: string;
  status: SessionStatus;
  unitScope: string; // 'all' or companyId
  standardSetId: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  isLocked?: boolean;
  lockedAt?: string;
  lockedBy?: string;
}

export interface BulkSoldierInput {
  code: string;
  fullName: string;
  rank: string;
  position?: string;
  birthYear: number;
  birthDate?: string;
  gender: Gender;
  companyId: string;
  platoonId?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  healthCategory?: HealthCategory;
  healthNote?: string;
}

export interface TestResult {
  id: string;
  sessionId: string;
  soldierId: string;
  exerciseId: string;
  rawValue: number | null; // stored in base numeric unit (seconds for time, reps for count, meters, 1/0 for pass_fail)
  displayValue: string;
  grade: GradeLevel;
  isExempt: boolean;
  note: string;
  recordedBy: string;
  updatedAt: string;
}

export interface HealthLog {
  id: string;
  soldierId: string;
  recordedDate: string;
  healthCategory: HealthCategory;
  conditionTitle: string;
  exemptExerciseIds: string[];
  expectedRecoveryDate: string;
  notes: string;
  recordedBy: string;
  createdAt: string;
}

export interface SystemSettings {
  unitName: string;
  parentUnitName: string;
  passRateTarget: number; // Default 80% per QĐNDVN
}

export interface ConnectedClientInfo {
  id: string;
  fullName: string;
  role: UserRole;
  ip: string;
  connectedAt: string;
}

export interface LanNetworkInfo {
  port: number;
  hostname: string;
  lanUrls: string[];
  activeClients: ConnectedClientInfo[];
  dbPath: string;
  dbSizeBytes: number;
}

export interface BootstrapSnapshot {
  settings: SystemSettings;
  units: Unit[];
  soldiers: Soldier[];
  exercises: Exercise[];
  standardSets: StandardSet[];
  standards: FitnessStandard[];
  sessions: TestSession[];
  results: TestResult[];
  healthLogs: HealthLog[];
  users?: AuthUser[];
}

export interface SyncEventMessage {
  type: 'sync:refresh' | 'presence:update' | 'ping' | 'pong';
  entity?: string;
  actorId?: string;
  actorName?: string;
  summary?: string;
  timestamp: string;
  activeClients?: ConnectedClientInfo[];
}
