import type {
  AgeGroup,
  Exercise,
  FitnessStandard,
  Gender,
  GradeLevel,
  MeasurementUnit,
  Soldier,
  TestResult,
} from './types.ts';

export const CURRENT_REFERENCE_YEAR = new Date().getFullYear();

export function calculateAge(birthYear: number, referenceYear = CURRENT_REFERENCE_YEAR): number {
  return Math.max(18, referenceYear - birthYear);
}

export function getAgeGroup(birthYear: number, referenceYear = CURRENT_REFERENCE_YEAR): AgeGroup {
  const age = calculateAge(birthYear, referenceYear);
  if (age <= 35) return 'under_36';
  if (age <= 40) return '36_40';
  if (age <= 45) return '41_45';
  return 'over_45';
}

export const AGE_GROUP_LABELS: Record<AgeGroup, string> = {
  under_36: 'Nhóm 1 (≤ 35 tuổi)',
  '36_40': 'Nhóm 2 (36–40 tuổi)',
  '41_45': 'Nhóm 3 (41–45 tuổi)',
  over_45: 'Trên 45 tuổi (Duy trì)',
};

export const ROLE_LABELS: Record<'commander' | 'officer' | 'viewer', string> = {
  commander: 'Chỉ huy',
  officer: 'Cán bộ huấn luyện',
  viewer: 'Người xem',
};

export const HEALTH_CATEGORY_LABELS: Record<string, string> = {
  loai_1: 'Sức khỏe Loại 1',
  loai_2: 'Sức khỏe Loại 2',
  loai_3: 'Sức khỏe Loại 3',
  tam_mien: 'Tạm miễn kiểm tra',
};

export const GRADE_LABELS: Record<GradeLevel, string> = {
  gioi: 'Giỏi',
  kha: 'Khá',
  dat: 'Đạt',
  khong_dat: 'Chưa đạt',
  mien: 'Miễn kiểm tra',
  chua_nhap: 'Chưa nhập',
};

export const GRADE_POINTS: Record<GradeLevel, number> = {
  gioi: 3,
  kha: 2,
  dat: 1,
  khong_dat: 0,
  mien: 0,
  chua_nhap: 0,
};

/**
 * Parses a user-entered string into a numeric base value.
 * - For `phut_giay`: accepts "12:45", "12'45", "12p45", or plain seconds like "765"
 * - For `giay`: accepts "13.4", "13,4", "13\"4"
 * - For `lan` / `met`: numeric value
 * - For `dat_khong_dat`: "1", "dat", "đạt", "pass" -> 1; "0", "khong", "không đạt" -> 0
 */
export function parseMeasurementInput(input: string, unit: MeasurementUnit): number | null {
  const cleaned = input.trim().toLowerCase();
  if (!cleaned) return null;

  if (unit === 'dat_khong_dat') {
    if (['1', 'dat', 'đạt', 'pass', 'ok', 'co', 'có', 'true'].includes(cleaned)) return 1;
    if (['0', 'khong', 'không', 'khong dat', 'không đạt', 'fail', 'false'].includes(cleaned)) return 0;
    const n = Number(cleaned.replace(',', '.'));
    if (!Number.isNaN(n)) return n >= 1 ? 1 : 0;
    return null;
  }

  if (unit === 'phut_giay') {
    // Support mm:ss, mm'ss, mm'ss", mmp ss
    const match = cleaned.match(/^(\d{1,2})\s*[:'p]\s*(\d{1,2}(?:[.,]\d+)?)"?$/);
    if (match) {
      const mins = parseInt(match[1], 10);
      const secs = parseFloat(match[2].replace(',', '.'));
      if (secs >= 0 && secs < 60) {
        return Math.round((mins * 60 + secs) * 10) / 10;
      }
      return null;
    }
    const numeric = Number(cleaned.replace(',', '.'));
    if (!Number.isNaN(numeric) && numeric > 0) {
      // If user typed something like 12.5 for 3000m? Better treat >= 60 as seconds, < 60 as minutes only if unambiguous; require mm:ss or seconds >= 60
      return numeric >= 60 ? Math.round(numeric * 10) / 10 : Math.round(numeric * 60 * 10) / 10;
    }
    return null;
  }

  if (unit === 'giay') {
    const normalized = cleaned.replace('"', '.').replace(',', '.').replace(/s$/, '');
    const numeric = Number(normalized);
    if (!Number.isNaN(numeric) && numeric > 0 && numeric < 3600) {
      return Math.round(numeric * 100) / 100;
    }
    return null;
  }

  const normalized = cleaned.replace(',', '.').replace(/m$/, '');
  const numeric = Number(normalized);
  if (!Number.isNaN(numeric) && numeric >= 0 && numeric < 100000) {
    return Math.round(numeric * 10) / 10;
  }
  return null;
}

export function formatMeasurementValue(rawValue: number | null, unit: MeasurementUnit): string {
  if (rawValue === null || Number.isNaN(rawValue)) return '';
  if (unit === 'dat_khong_dat') {
    return rawValue >= 1 ? 'Đạt' : 'Chưa đạt';
  }
  if (unit === 'phut_giay') {
    const totalSeconds = Math.round(rawValue);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }
  if (unit === 'giay') {
    return `${rawValue.toFixed(1)}s`;
  }
  if (unit === 'met') {
    return `${rawValue}m`;
  }
  return `${Math.round(rawValue)}`;
}

export function evaluateExerciseGrade(
  rawValue: number | null,
  exercise: Exercise,
  standard: FitnessStandard | undefined,
  isExempt: boolean,
  ageGroup: AgeGroup
): GradeLevel {
  if (isExempt) return 'mien';
  if (rawValue === null || Number.isNaN(rawValue)) return 'chua_nhap';

  if (exercise.direction === 'pass_fail' || exercise.unit === 'dat_khong_dat') {
    return rawValue >= 1 ? 'dat' : 'khong_dat';
  }

  if (ageGroup === 'over_45' && !standard) {
    return 'dat';
  }

  if (!standard) {
    return 'dat';
  }

  if (exercise.direction === 'lower_better') {
    if (rawValue <= standard.gioiThreshold) return 'gioi';
    if (rawValue <= standard.khaThreshold) return 'kha';
    if (rawValue <= standard.datThreshold) return 'dat';
    return 'khong_dat';
  } else {
    if (rawValue >= standard.gioiThreshold) return 'gioi';
    if (rawValue >= standard.khaThreshold) return 'kha';
    if (rawValue >= standard.datThreshold) return 'dat';
    return 'khong_dat';
  }
}

export function findStandard(
  standards: FitnessStandard[],
  exerciseId: string,
  gender: Gender,
  ageGroup: AgeGroup
): FitnessStandard | undefined {
  const exact = standards.find(
    (s) => s.exerciseId === exerciseId && s.gender === gender && s.ageGroup === ageGroup
  );
  if (exact) return exact;
  // Fallback to 41_45 for over_45 if not explicitly configured
  if (ageGroup === 'over_45') {
    return standards.find(
      (s) => s.exerciseId === exerciseId && s.gender === gender && s.ageGroup === '41_45'
    );
  }
  return undefined;
}

/**
 * Overall soldier classification in a test session following QĐNDVN practice:
 * - Exempt for all mandatory exercises or healthCategory === 'tam_mien' with no scored tests => 'mien'
 * - No scored mandatory exercises => 'chua_nhap'
 * - Any scored mandatory exercise is 'khong_dat' => 'khong_dat'
 * - All scored exercises evaluated:
 *   - Average score >= 2.5 and no exercise below 'kha' (excluding pass_fail exercises that are 'dat') => 'gioi'
 *   - Average score >= 1.65 => 'kha'
 *   - Otherwise => 'dat'
 */
export function evaluateOverallSoldierGrade(
  soldier: Soldier,
  sessionResults: TestResult[],
  exercises: Exercise[]
): { grade: GradeLevel; avgScore: number; completedCount: number; mandatoryCount: number } {
  const mandatory = exercises.filter((e) => e.isMandatory);
  const byEx = new Map<string, TestResult>();
  for (const r of sessionResults) {
    byEx.set(r.exerciseId, r);
  }

  const gradedMandatory = mandatory.map((ex) => {
    const res = byEx.get(ex.id);
    const isSoldierExempt =
      soldier.healthCategory === 'tam_mien' ||
      soldier.exemptExerciseIds.includes(ex.id) ||
      Boolean(res?.isExempt);
    return {
      exercise: ex,
      grade: isSoldierExempt ? ('mien' as GradeLevel) : (res?.grade ?? 'chua_nhap'),
    };
  });

  const nonExempt = gradedMandatory.filter((item) => item.grade !== 'mien');
  if (nonExempt.length === 0) {
    return { grade: 'mien', avgScore: 0, completedCount: 0, mandatoryCount: mandatory.length };
  }

  const scored = nonExempt.filter((item) => item.grade !== 'chua_nhap');
  if (scored.length === 0) {
    return { grade: 'chua_nhap', avgScore: 0, completedCount: 0, mandatoryCount: nonExempt.length };
  }

  const hasFail = scored.some((item) => item.grade === 'khong_dat');
  if (hasFail) {
    return {
      grade: 'khong_dat',
      avgScore: 0,
      completedCount: scored.length,
      mandatoryCount: nonExempt.length,
    };
  }

  // Scored quantitative exercises (exclude pass_fail from pulling down Giỏi/Khá)
  const quantitative = scored.filter((item) => item.exercise.direction !== 'pass_fail');
  if (quantitative.length === 0) {
    return {
      grade: 'dat',
      avgScore: 1,
      completedCount: scored.length,
      mandatoryCount: nonExempt.length,
    };
  }

  const totalPoints = quantitative.reduce((acc, item) => acc + GRADE_POINTS[item.grade], 0);
  const avg = totalPoints / quantitative.length;
  const hasBelowKha = quantitative.some((item) => item.grade === 'dat');

  let overall: GradeLevel = 'dat';
  if (avg >= 2.5 && !hasBelowKha) {
    overall = 'gioi';
  } else if (avg >= 1.65) {
    overall = 'kha';
  }

  return {
    grade: overall,
    avgScore: Math.round(avg * 100) / 100,
    completedCount: scored.length,
    mandatoryCount: nonExempt.length,
  };
}

export function calculateBmi(heightCm: number | null, weightKg: number | null): string {
  if (!heightCm || !weightKg || heightCm <= 0) return '—';
  const m = heightCm / 100;
  return (weightKg / (m * m)).toFixed(1);
}
