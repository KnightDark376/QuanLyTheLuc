import type {
  AgeGroup,
  Exercise,
  FitnessStandard,
  GradeLevel,
  MeasurementUnit,
  Soldier,
  TestResult,
  TestSession,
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
export function parseMeasurementInput(
  input: string,
  unit: MeasurementUnit,
  unitLabel?: string
): number | null {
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
    const numeric = Number(cleaned.replace(',', '.').replace(/s$/, ''));
    if (!Number.isNaN(numeric) && numeric > 0) {
      // Exercises whose displayed unit is "Giây" (e.g. Vượt v/c K91: 0'53) treat plain numbers directly as seconds
      if (unitLabel && unitLabel.trim().toLowerCase() === 'giây') {
        return Math.round(numeric * 10) / 10;
      }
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
    return unit === 'met' ? Math.round(numeric * 100) / 100 : Math.round(numeric * 10) / 10;
  }
  return null;
}

export function getExerciseUnitLabel(exercise: Pick<Exercise, 'unit' | 'unitLabel'>): string {
  if (exercise.unitLabel) return exercise.unitLabel;
  if (exercise.unit === 'giay') return 'Giây';
  if (exercise.unit === 'phut_giay') return 'Phút';
  if (exercise.unit === 'lan') return 'Lần';
  if (exercise.unit === 'met') return 'Mét';
  return 'Đạt/K.Đạt';
}

export function formatStandardThreshold(value: number, unit: MeasurementUnit): string {
  if (Number.isNaN(value)) return '';
  if (unit === 'dat_khong_dat') return value >= 1 ? 'Đạt' : 'Chưa đạt';
  if (unit === 'giay') {
    return value.toFixed(1).replace('.', '"');
  }
  if (unit === 'phut_giay') {
    const totalSeconds = Math.round(value);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}'${secs.toString().padStart(2, '0')}`;
  }
  if (unit === 'met') {
    if (value >= 20 && Number.isInteger(value)) return String(value);
    return value.toFixed(2).replace('.', ',');
  }
  return String(Math.round(value));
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
    return `${mins}'${secs.toString().padStart(2, '0')}`;
  }
  if (unit === 'giay') {
    return rawValue.toFixed(1).replace('.', '"');
  }
  if (unit === 'met') {
    if (rawValue >= 20 && Number.isInteger(rawValue)) return `${rawValue}m`;
    return `${rawValue.toFixed(2).replace('.', ',')}m`;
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
  standardSetId?: string
): FitnessStandard | undefined {
  if (standardSetId) {
    const exact = standards.find(
      (s) => s.standardSetId === standardSetId && s.exerciseId === exerciseId
    );
    if (exact) return exact;
  }
  return standards.find((s) => s.exerciseId === exerciseId);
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
  const byEx = new Map<string, TestResult>();
  for (const r of sessionResults) {
    byEx.set(r.exerciseId, r);
  }

  const evaluatedAll = exercises.map((ex) => {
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

  // Include ALL scored exercises in this session (supports any subset of the standard table)
  const scored = evaluatedAll.filter(
    (item) => item.grade !== 'mien' && item.grade !== 'chua_nhap'
  );

  const mandatory = evaluatedAll.filter((item) => item.exercise.isMandatory);
  const nonExemptMandatory = mandatory.filter((item) => item.grade !== 'mien');
  const referenceTotal = Math.max(scored.length, nonExemptMandatory.length);

  if (scored.length === 0) {
    const allExempt =
      soldier.healthCategory === 'tam_mien' ||
      (mandatory.length > 0 && nonExemptMandatory.length === 0);
    if (allExempt) {
      return { grade: 'mien', avgScore: 0, completedCount: 0, mandatoryCount: mandatory.length };
    }
    return { grade: 'chua_nhap', avgScore: 0, completedCount: 0, mandatoryCount: referenceTotal };
  }

  const hasFail = scored.some((item) => item.grade === 'khong_dat');
  if (hasFail) {
    return {
      grade: 'khong_dat',
      avgScore: 0,
      completedCount: scored.length,
      mandatoryCount: referenceTotal,
    };
  }

  // Scored quantitative exercises (exclude pass_fail from pulling down Giỏi/Khá)
  const quantitative = scored.filter((item) => item.exercise.direction !== 'pass_fail');
  if (quantitative.length === 0) {
    return {
      grade: 'dat',
      avgScore: 1,
      completedCount: scored.length,
      mandatoryCount: referenceTotal,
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
    mandatoryCount: referenceTotal,
  };
}

export function calculateBmi(heightCm: number | null, weightKg: number | null): string {
  if (!heightCm || !weightKg || heightCm <= 0) return '—';
  const m = heightCm / 100;
  return (weightKg / (m * m)).toFixed(1);
}

export function formatBirthDate(birthDate: string | null | undefined, birthYear: number): string {
  if (birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    const [y, m, d] = birthDate.split('-');
    return `${d}/${m}/${y}`;
  }
  return String(birthYear);
}

export type ProgressionTrend = 'improved' | 'declined' | 'stable' | 'single';

export interface ExerciseProgressionPoint {
  sessionId: string;
  sessionTitle: string;
  date: string;
  dateLabel: string;
  rawValue: number;
  displayValue: string;
  grade: GradeLevel;
  unitAvgRawValue: number | null;
  unitAvgDisplay: string;
}

export interface ExerciseProgression {
  exercise: Exercise;
  points: ExerciseProgressionPoint[];
  trend: ProgressionTrend;
  deltaRaw: number;
  deltaLabel: string;
  latestGrade: GradeLevel;
  latestDisplay: string;
  latestUnitAvgDisplay: string;
  commentary: string;
  recommendedAction: string;
}

export interface SoldierProgressionSummary {
  overallTrend: 'improved' | 'declined' | 'mixed' | 'stable' | 'single' | 'none';
  overallLabel: string;
  commentary: string;
  highlights: string[];
  exerciseProgressions: ExerciseProgression[];
}

interface ExerciseTrainingDrills {
  remedial: string;
  improve: string;
  maintain: string;
}

const EXERCISE_DRILLS_BY_ID: Record<string, ExerciseTrainingDrills> = {
  ex_100m: {
    remedial:
      'Tăng cường tập xuất phát thấp, chạy đạp sau và biến tốc cự ly ngắn 30–60m (3 buổi/tuần) để cải thiện sức bật và tốc độ đoạn đầu.',
    improve:
      'Bổ sung bài tập chạy nâng cao đùi tần số cao và chạy lặp lại 60–80m bấm giờ để rút ngắn thành tích lên mức cao hơn.',
    maintain:
      'Duy trì 1–2 buổi chạy tốc độ ngắn/tuần kết hợp khởi động kỹ nhóm cơ đùi sau để giữ vững phong độ Giỏi và phòng chấn thương.',
  },
  ex_50mx2: {
    remedial:
      'Luyện kỹ thuật giảm tốc, hạ trọng tâm vòng cọc mốc gọn và bứt tốc 20m đầu ngay sau khi quay đầu.',
    improve:
      'Tập chạy con thoi 25m–50m đổi hướng liên hoàn kết hợp sức mạnh cổ chân nhằm giảm thời gian mất đà tại điểm vòng.',
    maintain:
      'Duy trì bài tập phản xạ quay đầu nhanh và bước chạy tăng tốc đoạn ngắn để giữ ổn định thành tích loại Giỏi.',
  },
  ex_xadon: {
    remedial:
      'Tổ chức tập bổ trợ kéo xà chia nhỏ nhiều hiệp (5 hiệp × số lần tối đa), kết hợp giữ tĩnh trên xà và tập tăng lực cẳng tay – cơ xô mỗi ngày.',
    improve:
      'Áp dụng giáo án tăng dần số lần theo kiểu bậc thang (kim tự tháp) và kiểm soát nhịp thở đều khi kéo để vượt ngưỡng kế tiếp.',
    maintain:
      'Duy trì lịch kéo xà đều đặn 3–4 buổi/tuần đúng kỹ thuật (không văng người) để giữ vững sức mạnh kéo loại Giỏi.',
  },
  ex_xakep: {
    remedial:
      'Tập bổ trợ chống đẩy tay hẹp/tay rộng và chống xà kép chia hiệp ngắn để tăng sức mạnh cơ ngực, cơ tam đầu và ổn định khớp vai.',
    improve:
      'Tăng số lần mỗi hiệp theo chu kỳ tuần, kết hợp giữ thẳng thân người và xuống đủ biên độ để nâng hạng thành tích.',
    maintain:
      'Duy trì 3 buổi chống xà kép/tuần kèm khởi động kỹ khớp vai – cổ tay để giữ chắc mức Giỏi.',
  },
  ex_nangta: {
    remedial:
      'Chỉnh lại kỹ thuật phối hợp lực chân – hông – lưng khi đẩy tạ 25kg (tránh chỉ dùng sức tay), tập theo tổ hợp 3–4 hiệp/buổi.',
    improve:
      'Rèn nhịp thở đều theo từng nhịp nâng và tăng sức mạnh cơ lõi (plank, gập bụng, gánh tạ nhẹ) để tăng tổng số lần nâng.',
    maintain:
      'Duy trì tập tạ đúng tư thế lưng thẳng 2–3 buổi/tuần nhằm bảo toàn phong độ Giỏi và tránh quá tải thắt lưng.',
  },
  ex_nhayxa: {
    remedial:
      'Chỉnh lại cự ly chạy đà ổn định, điểm giậm nhảy dứt khoát không phạm ván, kết hợp bật bục và bật cóc tăng sức bật cơ đùi.',
    improve:
      'Tập phối hợp chạy đà tăng tốc đều với động tác đánh tay và thu chân trên không để tăng thêm độ dài cú nhảy.',
    maintain:
      'Duy trì bài tập bật bộc phát nhẹ và căn bước đà chuẩn trước mỗi đợt kiểm tra để giữ ổn định loại Giỏi.',
  },
  ex_bat3buoc: {
    remedial:
      'Luyện nhịp phối hợp đánh tay – bật liên hoàn 3 bước không bị khựng, bổ sung bật xa tại chỗ và bài tập tăng sức mạnh cổ chân.',
    improve:
      'Tăng cường bật vượt rào thấp liên tục và tối ưu góc bật bước 2–3 để đẩy xa cự ly tổng.',
    maintain:
      'Duy trì các bài tập sức bật đàn hồi 2 buổi/tuần kết hợp giãn cơ bắp chân để bảo vệ khớp cổ chân và giữ mức Giỏi.',
  },
  ex_3000m: {
    remedial:
      'Phân bổ tốc độ đều ngay từ km đầu, tập chạy bền 3–5km mang trang bị tăng dần khối lượng (3 buổi/tuần) kết hợp rèn nhịp thở sâu 2-2/3-3.',
    improve:
      'Kết hợp chạy bền nền tảng với chạy biến tốc 400–800m mang vũ khí gọn để cải thiện ngưỡng chịu đựng và rút đích 400m cuối.',
    maintain:
      'Duy trì chạy bền vũ trang 2 buổi/tuần ở nhịp độ kiểm soát để giữ vững nền tảng thể lực loại Giỏi.',
  },
  ex_3000m_thuong: {
    remedial:
      'Xây dựng lại nền tảng sức bền bằng chạy chậm liên tục 20–30 phút (3–4 buổi/tuần), tránh xuất phát quá nhanh gây hụt hơi giữa chặng.',
    improve:
      'Đưa bài tập chạy biến tốc 600–1000m bấm giờ và điều chỉnh guồng chân đều để rút ngắn thời gian về đích.',
    maintain:
      'Duy trì lịch chạy bền định kỳ 2–3 buổi/tuần kết hợp phục hồi, giãn cơ sau chạy để giữ phong độ Giỏi bền vững.',
  },
  ex_vc_100: {
    remedial:
      'Tập tách riêng từng chướng ngại vật (tường, cầu độc mộc, rào) cho nhuần nhuyễn để loại bỏ lỗi khựng, sau đó mới ghép chạy liên hoàn.',
    improve:
      'Luyện chuyển tiếp nhanh giữa các chướng ngại và chạy ghép tuyến bấm giờ từng chặng để rút ngắn thêm thời gian hoàn thành.',
    maintain:
      'Duy trì luyện tập ghép tuyến định kỳ chú trọng kỹ thuật tiếp đất an toàn nhằm giữ vững tốc độ loại Giỏi.',
  },
  ex_vc_k91: {
    remedial:
      'Củng cố kỹ thuật từng chướng ngại tuyến K91 và động tác tiếp đất an toàn, tập ghép đoạn ngắn trước khi chạy toàn tuyến bấm giờ.',
    improve:
      'Rèn tốc độ chuyển nhịp giữa các chướng ngại và sức mạnh bộc phát toàn thân để rút gọn thêm 2–4 giây.',
    maintain:
      'Duy trì chạy tuyến K91 định kỳ theo đúng quy chuẩn an toàn thao trường để giữ chắc thành tích loại Giỏi.',
  },
  ex_boi: {
    remedial:
      'Chỉnh lại kỹ thuật thở nước đều hai bên và tư thế thân nổi thẳng giảm lực cản; tập bơi ngắt quãng 25m–50m tăng dần cự ly liên tục.',
    improve:
      'Rèn nhịp đạp chân gọn và quạt tay dài hết biên độ kết hợp bơi liên tục 3 phút bấm cự ly để vươn lên hạng cao hơn.',
    maintain:
      'Duy trì bơi rèn luyện 1–2 buổi/tuần giữ cảm giác nước và nhịp thở sâu để bảo toàn thành tích Giỏi.',
  },
};

function getExerciseDrills(exercise: Exercise): ExerciseTrainingDrills {
  if (EXERCISE_DRILLS_BY_ID[exercise.id]) {
    return EXERCISE_DRILLS_BY_ID[exercise.id];
  }
  const cat = (exercise.category || '').toLowerCase();
  if (cat.includes('nhanh')) {
    return {
      remedial: 'Tăng cường bài tập xuất phát, phản xạ và chạy tốc độ ngắn 30–60m (3 buổi/tuần).',
      improve: 'Kết hợp tập tần số bước chạy và bứt tốc bấm giờ cự ly ngắn để nâng hạng thành tích.',
      maintain: 'Duy trì tập tốc độ ngắn định kỳ kèm khởi động kỹ cơ đùi để giữ phong độ Giỏi.',
    };
  }
  if (cat.includes('mạnh')) {
    return {
      remedial: 'Tập sức mạnh bổ trợ chia nhiều hiệp ngắn mỗi ngày, ưu tiên đúng kỹ thuật động tác.',
      improve: 'Tăng dần khối lượng và số lần lặp theo tuần kết hợp kiểm soát nhịp thở đều.',
      maintain: 'Duy trì lịch rèn sức mạnh 2–3 buổi/tuần đúng kỹ thuật để giữ vững mức Giỏi.',
    };
  }
  if (cat.includes('bền')) {
    return {
      remedial: 'Tăng dần thời lượng chạy/tập bền cường độ vừa (3 buổi/tuần) và rèn nhịp thở đều.',
      improve: 'Bổ sung bài tập biến tốc trung bình để nâng ngưỡng chịu đựng và cải thiện tốc độ về đích.',
      maintain: 'Duy trì bài tập sức bền định kỳ 2 buổi/tuần để bảo toàn nền tảng thể lực loại Giỏi.',
    };
  }
  if (cat.includes('tổng hợp')) {
    return {
      remedial: 'Tập tách riêng từng chướng ngại vật cho thuần thục trước khi ghép chạy liên hoàn toàn tuyến.',
      improve: 'Luyện chuyển tiếp nhanh giữa các giai đoạn và bấm giờ từng đoạn để rút ngắn thời gian.',
      maintain: 'Duy trì tập ghép toàn tuyến định kỳ kết hợp bảo đảm an toàn tiếp đất để giữ mức Giỏi.',
    };
  }
  if (cat.includes('bơi')) {
    return {
      remedial: 'Chỉnh kỹ thuật thở nước và tư thế lướt thẳng, tập bơi ngắt quãng tăng dần cự ly liên tục.',
      improve: 'Tối ưu độ dài sải tay và nhịp đạp chân để tăng cự ly bơi trong cùng thời gian.',
      maintain: 'Duy trì bơi rèn luyện định kỳ 1–2 buổi/tuần để giữ cảm giác nước và thành tích Giỏi.',
    };
  }
  return {
    remedial: 'Tổ chức kèm cặp kỹ thuật động tác và tập bổ trợ định kỳ 3 buổi/tuần trước đợt kiểm tra tiếp theo.',
    improve: 'Tăng dần cường độ rèn luyện theo kế hoạch tuần để nâng xếp loại ở đợt kiểm tra tới.',
    maintain: 'Duy trì cường độ tập luyện ổn định hiện tại để giữ vững thành tích loại Giỏi.',
  };
}

function buildPerExerciseGuidance(
  exercise: Exercise,
  latestDisplay: string,
  latestGrade: GradeLevel,
  trend: ProgressionTrend,
  deltaLabel: string
): { commentary: string; recommendedAction: string } {
  const drills = getExerciseDrills(exercise);
  const gradeLabel = GRADE_LABELS[latestGrade];

  let commentary = '';
  let recommendedAction = '';

  if (latestGrade === 'khong_dat') {
    if (trend === 'declined') {
      commentary = `Đợt gần nhất đạt ${latestDisplay} (${gradeLabel}), giảm (${deltaLabel}) so với đợt trước; phong độ đang đi xuống rõ rệt.`;
      recommendedAction = `Kiểm tra lại tình trạng sức khỏe, đưa vào diện kèm cặp bổ trợ ngay. ${drills.remedial}`;
    } else if (trend === 'improved') {
      commentary = `Đợt gần nhất đạt ${latestDisplay} (${gradeLabel}); tuy đã cải thiện (${deltaLabel}) nhưng vẫn chưa vượt ngưỡng Đạt.`;
      recommendedAction = `Tiếp tục bám sát đà tiến bộ hiện có và tăng cường buổi phụ đạo. ${drills.remedial}`;
    } else if (trend === 'stable') {
      commentary = `Thành tích dừng ở mức ${latestDisplay} (${gradeLabel}) và chưa cải thiện so với đợt trước.`;
      recommendedAction = `Điều chỉnh lại giáo án tập luyện sát thể trạng quân nhân. ${drills.remedial}`;
    } else {
      commentary = `Ghi nhận 1 đợt đạt ${latestDisplay} (${gradeLabel}), hiện còn thấp hơn ngưỡng chuẩn yêu cầu.`;
      recommendedAction = `Sớm xây dựng kế hoạch tập bổ trợ riêng cho nội dung này. ${drills.remedial}`;
    }
  } else if (latestGrade === 'gioi') {
    if (trend === 'improved') {
      commentary = `Đạt loại Giỏi (${latestDisplay}) và tiếp tục tiến bộ (${deltaLabel}); đây là nội dung thế mạnh nổi bật.`;
      recommendedAction = `Biểu dương, có thể phân công làm nòng cốt hỗ trợ đồng đội trong tiểu đội. ${drills.maintain}`;
    } else if (trend === 'declined') {
      commentary = `Vẫn giữ mức Giỏi (${latestDisplay}) nhưng có dấu hiệu giảm nhẹ (${deltaLabel}) so với đợt trước.`;
      recommendedAction = `Chú ý nhịp độ tập luyện và chế độ hồi phục để tránh tụt xuống loại Khá. ${drills.maintain}`;
    } else {
      commentary = `Duy trì vững vàng ở mức Giỏi (${latestDisplay}), nền tảng kỹ thuật và thể lực rất tốt.`;
      recommendedAction = drills.maintain;
    }
  } else if (latestGrade === 'kha') {
    if (trend === 'improved') {
      commentary = `Đạt loại Khá (${latestDisplay}), tiến bộ tích cực (${deltaLabel}) và đang tiệm cận ngưỡng Giỏi.`;
      recommendedAction = `Đặt mục tiêu bứt phá lên loại Giỏi ở đợt kiểm tra tới. ${drills.improve}`;
    } else if (trend === 'declined') {
      commentary = `Đạt loại Khá (${latestDisplay}) nhưng thành tích giảm (${deltaLabel}) so với đợt trước.`;
      recommendedAction = `Rà soát lại khối lượng tập và khắc phục sớm điểm hụt để lấy lại phong độ. ${drills.improve}`;
    } else {
      commentary = `Ổn định ở mức Khá (${latestDisplay}), có nền tảng tốt để phấn đấu lên loại Giỏi.`;
      recommendedAction = drills.improve;
    }
  } else {
    // 'dat' or other scored non-fail grade
    if (trend === 'improved') {
      commentary = `Đạt yêu cầu (${latestDisplay}) và đang tiến bộ (${deltaLabel}), có triển vọng sớm lên loại Khá.`;
      recommendedAction = `Giữ vững đà rèn luyện và nâng nhẹ cường độ theo tuần. ${drills.improve}`;
    } else if (trend === 'declined') {
      commentary = `Thành tích giảm về mức Đạt (${latestDisplay}, ${deltaLabel}), sát ngưỡng không đạt nên cần chú ý.`;
      recommendedAction = `Củng cố lại kỹ thuật và tăng buổi tập bổ trợ tránh nguy cơ không đạt ở đợt sau. ${drills.remedial}`;
    } else {
      commentary = `Đạt yêu cầu cơ bản (${latestDisplay}), thành tích còn ở mức trung bình chưa bứt phá.`;
      recommendedAction = `Tăng cường rèn luyện chuyên sâu để nâng lên mức Khá. ${drills.improve}`;
    }
  }

  return { commentary, recommendedAction };
}

function formatDeltaText(deltaAbs: number, unit: MeasurementUnit, improved: boolean): string {
  if (unit === 'giay') {
    const v = (Math.round(deltaAbs * 10) / 10).toFixed(1).replace('.', ',');
    return improved ? `nhanh hơn ${v} giây` : `chậm hơn ${v} giây`;
  }
  if (unit === 'phut_giay') {
    const totalSec = Math.round(deltaAbs);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const text = mins > 0 ? `${mins} phút ${secs} giây` : `${secs} giây`;
    return improved ? `nhanh hơn ${text}` : `chậm hơn ${text}`;
  }
  if (unit === 'met') {
    const v =
      deltaAbs >= 10 && Number.isInteger(Math.round(deltaAbs * 100) / 100)
        ? String(Math.round(deltaAbs))
        : deltaAbs.toFixed(2).replace('.', ',');
    return improved ? `tăng ${v}m` : `giảm ${v}m`;
  }
  if (unit === 'lan') {
    const v = Math.round(deltaAbs);
    return improved ? `tăng ${v} lần` : `giảm ${v} lần`;
  }
  return improved ? 'đạt chuẩn' : 'chưa đạt';
}

export function formatAverageMeasurementValue(
  avg: number | null,
  unit: MeasurementUnit
): string {
  if (avg === null || Number.isNaN(avg)) return '—';
  if (unit === 'dat_khong_dat') return `${Math.round(avg * 100)}% đạt`;
  if (unit === 'phut_giay') return formatMeasurementValue(Math.round(avg), 'phut_giay');
  if (unit === 'giay') return avg.toFixed(1).replace('.', '"');
  if (unit === 'met') {
    if (avg >= 20) {
      return `${(Math.round(avg * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '')}m`;
    }
    return `${avg.toFixed(2).replace('.', ',')}m`;
  }
  return (Math.round(avg * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '');
}

export function analyzeSoldierProgression(
  soldier: Soldier,
  sessions: {id: string; title: string; date: string}[],
  results: TestResult[],
  exercises: Exercise[]
): SoldierProgressionSummary {
  const chronological = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  const soldierResults = results.filter((r) => r.soldierId === soldier.id);
  const resByKey = new Map(soldierResults.map((r) => [`${r.sessionId}::${r.exerciseId}`, r]));

  // Pre-compute unit-wide average per (sessionId, exerciseId) across all non-exempt scored soldiers
  const unitAgg = new Map<string, {sum: number; count: number}>();
  for (const r of results) {
    if (r.isExempt || r.rawValue === null || Number.isNaN(r.rawValue)) continue;
    const key = `${r.sessionId}::${r.exerciseId}`;
    const entry = unitAgg.get(key);
    if (entry) {
      entry.sum += r.rawValue;
      entry.count += 1;
    } else {
      unitAgg.set(key, {sum: r.rawValue, count: 1});
    }
  }

  const exerciseProgressions: ExerciseProgression[] = [];

  for (const ex of exercises) {
    const points: ExerciseProgressionPoint[] = [];
    for (const ses of chronological) {
      const r = resByKey.get(`${ses.id}::${ex.id}`);
      if (!r || r.isExempt || r.rawValue === null) continue;
      const agg = unitAgg.get(`${ses.id}::${ex.id}`);
      const unitAvgRaw =
        agg && agg.count > 0
          ? ex.unit === 'phut_giay'
            ? Math.round(agg.sum / agg.count)
            : ex.unit === 'met' && agg.sum / agg.count < 20
              ? Math.round((agg.sum / agg.count) * 100) / 100
              : Math.round((agg.sum / agg.count) * 10) / 10
          : null;

      points.push({
        sessionId: ses.id,
        sessionTitle: ses.title,
        date: ses.date,
        dateLabel: ses.date.length >= 10 ? `${ses.date.slice(8, 10)}/${ses.date.slice(5, 7)}` : ses.date,
        rawValue: r.rawValue,
        displayValue: r.displayValue || formatMeasurementValue(r.rawValue, ex.unit),
        grade: r.grade,
        unitAvgRawValue: unitAvgRaw,
        unitAvgDisplay: formatAverageMeasurementValue(unitAvgRaw, ex.unit),
      });
    }
    if (points.length === 0) continue;

    const first = points[0];
    const latest = points[points.length - 1];
    let trend: ProgressionTrend = 'single';
    let deltaRaw = 0;
    let deltaLabel = 'Mới có 1 đợt';

    if (points.length >= 2) {
      const prev = points[points.length - 2];
      deltaRaw = latest.rawValue - prev.rawValue;
      const eps = ex.unit === 'giay' || ex.unit === 'met' ? 0.05 : 0.5;
      if (Math.abs(deltaRaw) < eps) {
        trend = 'stable';
        deltaLabel = 'Ổn định';
      } else if (ex.direction === 'lower_better') {
        const improved = deltaRaw < 0;
        trend = improved ? 'improved' : 'declined';
        deltaLabel = formatDeltaText(Math.abs(deltaRaw), ex.unit, improved);
      } else {
        const improved = deltaRaw > 0;
        trend = improved ? 'improved' : 'declined';
        deltaLabel = formatDeltaText(Math.abs(deltaRaw), ex.unit, improved);
      }
      // If comparing across > 2 sessions and latest == prev, check overall first->latest
      if (trend === 'stable' && points.length > 2) {
        const totalDelta = latest.rawValue - first.rawValue;
        if (Math.abs(totalDelta) >= eps) {
          const improved = ex.direction === 'lower_better' ? totalDelta < 0 : totalDelta > 0;
          trend = improved ? 'improved' : 'declined';
          deltaLabel = `${formatDeltaText(Math.abs(totalDelta), ex.unit, improved)} (so với đợt đầu)`;
        }
      }
    }

    const guidance = buildPerExerciseGuidance(
      ex,
      latest.displayValue,
      latest.grade,
      trend,
      deltaLabel
    );

    exerciseProgressions.push({
      exercise: ex,
      points,
      trend,
      deltaRaw,
      deltaLabel,
      latestGrade: latest.grade,
      latestDisplay: latest.displayValue,
      latestUnitAvgDisplay: latest.unitAvgDisplay,
      commentary: guidance.commentary,
      recommendedAction: guidance.recommendedAction,
    });
  }

  if (exerciseProgressions.length === 0) {
    return {
      overallTrend: 'none',
      overallLabel: 'Chưa có dữ liệu',
      commentary:
        'Chưa có kết quả kiểm tra thể lực nào được ghi nhận cho quân nhân này để đánh giá xu hướng tiến bộ.',
      highlights: [],
      exerciseProgressions: [],
    };
  }

  const multiPoint = exerciseProgressions.filter((p) => p.points.length >= 2);
  const improvedList = multiPoint.filter((p) => p.trend === 'improved');
  const declinedList = multiPoint.filter((p) => p.trend === 'declined');
  const stableList = multiPoint.filter((p) => p.trend === 'stable');
  const failedLatest = exerciseProgressions.filter((p) => p.latestGrade === 'khong_dat');
  const gioiLatest = exerciseProgressions.filter((p) => p.latestGrade === 'gioi');

  const highlights: string[] = [];
  if (improvedList.length > 0) {
    highlights.push(
      `Tiến bộ ở ${improvedList.length} môn: ${improvedList
        .map((p) => `${p.exercise.name} (${p.deltaLabel})`)
        .join(', ')}.`
    );
  }
  if (declinedList.length > 0) {
    highlights.push(
      `Giảm thành tích ở ${declinedList.length} môn: ${declinedList
        .map((p) => `${p.exercise.name} (${p.deltaLabel})`)
        .join(', ')}.`
    );
  }
  if (failedLatest.length > 0) {
    highlights.push(
      `Cần rèn luyện bổ trợ gấp: ${failedLatest
        .map((p) => `${p.exercise.name} (${p.latestDisplay} — Chưa đạt)`)
        .join(', ')}.`
    );
  } else if (gioiLatest.length > 0) {
    highlights.push(
      `Thế mạnh đạt loại Giỏi: ${gioiLatest.map((p) => p.exercise.name).join(', ')}.`
    );
  }

  if (multiPoint.length === 0) {
    const commentary =
      failedLatest.length > 0
        ? `Mới ghi nhận kết quả của 1 đợt kiểm tra. Hiện còn ${failedLatest.length} nội dung chưa đạt (${failedLatest.map((p) => p.exercise.name).join(', ')}); cần tổ chức rèn luyện bổ trợ trước đợt kiểm tra tiếp theo.`
        : `Mới ghi nhận kết quả của 1 đợt kiểm tra (${gioiLatest.length}/${exerciseProgressions.length} môn đạt Giỏi). Hệ thống sẽ tự động phân tích xu hướng tiến bộ khi có thêm kết quả ở đợt tiếp theo.`;
    return {
      overallTrend: 'single',
      overallLabel: 'Mới có 1 đợt kiểm tra',
      commentary,
      highlights,
      exerciseProgressions,
    };
  }

  let overallTrend: SoldierProgressionSummary['overallTrend'] = 'stable';
  let overallLabel = 'Phong độ ổn định';
  let commentary = '';

  if (improvedList.length > 0 && declinedList.length === 0) {
    overallTrend = 'improved';
    overallLabel = 'Tiến bộ rõ rệt';
    commentary =
      failedLatest.length > 0
        ? `Quân nhân có tiến bộ tích cực ở ${improvedList.length}/${multiPoint.length} nội dung kiểm tra. Tuy nhiên vẫn còn nội dung chưa đạt chuẩn (${failedLatest.map((p) => p.exercise.name).join(', ')}), cần tiếp tục bám sát kế hoạch huấn luyện bổ trợ.`
        : `Quân nhân tiến bộ rõ rệt qua các đợt kiểm tra (${improvedList.length}/${multiPoint.length} môn cải thiện thành tích, không có môn nào thụt lùi). Đề nghị biểu dương và tiếp tục duy trì cường độ rèn luyện hiện tại.`;
  } else if (declinedList.length > 0 && improvedList.length === 0) {
    overallTrend = 'declined';
    overallLabel = 'Thụt lùi — Cần chú ý';
    commentary = `Thành tích có xu hướng giảm ở ${declinedList.length}/${multiPoint.length} nội dung kiểm tra (${declinedList.map((p) => p.exercise.name).join(', ')}). Đề nghị cán bộ huấn luyện kiểm tra lại tình trạng sức khỏe và tổ chức kèm cặp nâng cao thể lực.`;
  } else if (improvedList.length > declinedList.length) {
    overallTrend = 'improved';
    overallLabel = 'Xu hướng tiến bộ';
    commentary = `Nhìn chung quân nhân có tiến bộ (${improvedList.length} môn tăng, ${declinedList.length} môn giảm). Cần tập trung khắc phục nội dung giảm sút là ${declinedList.map((p) => p.exercise.name).join(', ')} để nâng cao kết quả đồng đều.`;
  } else if (declinedList.length > improvedList.length) {
    overallTrend = 'declined';
    overallLabel = 'Xu hướng giảm sút';
    commentary = `Kết quả có xu hướng chững và giảm ở nhiều nội dung (${declinedList.length} môn giảm so với ${improvedList.length} môn tăng). Cần ưu tiên rèn luyện lại các nhóm ${Array.from(new Set(declinedList.map((p) => p.exercise.category))).join(', ')}.`;
  } else if (improvedList.length > 0 && declinedList.length > 0) {
    overallTrend = 'mixed';
    overallLabel = 'Tiến bộ chưa đồng đều';
    commentary = `Thành tích biến động không đồng đều giữa các nội dung (${improvedList.length} môn tiến bộ, ${declinedList.length} môn thụt lùi). Nên giữ vững các môn thế mạnh và tăng bài tập bổ trợ cho ${declinedList.map((p) => p.exercise.name).join(', ')}.`;
  } else if (stableList.length > 0) {
    overallTrend = 'stable';
    overallLabel = 'Phong độ ổn định';
    commentary =
      failedLatest.length > 0
        ? `Thành tích duy trì ổn định qua các đợt nhưng vẫn chưa vượt qua ngưỡng chuẩn ở ${failedLatest.map((p) => p.exercise.name).join(', ')}. Cần điều chỉnh giáo án tăng cường độ tập luyện.`
        : `Quân nhân duy trì phong độ thể lực ổn định qua các đợt kiểm tra. Có thể đặt mục tiêu nâng hạng ở các nội dung tiệm cận mức Giỏi.`;
  }

  return {
    overallTrend,
    overallLabel,
    commentary,
    highlights,
    exerciseProgressions,
  };
}

export interface UniformYAxisConfig {
  domain: [number, number];
  ticks: number[];
  step: number;
}

const STEP_LADDERS: Record<MeasurementUnit, number[]> = {
  giay: [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 20, 30, 60],
  phut_giay: [5, 10, 15, 20, 30, 60, 120, 180, 300, 600],
  lan: [1, 2, 5, 10, 20, 25, 50, 100],
  met: [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100],
  dat_khong_dat: [1],
};

function roundClean(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Computes strictly uniform Y-axis domain and tick array for a given unit
 * so intervals between every adjacent tick are mathematically identical
 * and never distorted by display rounding.
 */
export function computeUniformYAxis(
  values: number[],
  unit: MeasurementUnit,
  options?: { startAtZero?: boolean; maxIntervals?: number }
): UniformYAxisConfig {
  if (unit === 'dat_khong_dat') {
    return { domain: [0, 1], ticks: [0, 1], step: 1 };
  }

  const startAtZero = options?.startAtZero ?? false;
  const maxIntervals = options?.maxIntervals ?? 5;
  const finite = values.filter((v) => typeof v === 'number' && Number.isFinite(v));

  if (finite.length === 0) {
    return { domain: [0, 4], ticks: [0, 1, 2, 3, 4], step: 1 };
  }

  const dataMin = Math.min(...finite);
  const dataMax = Math.max(...finite);

  let targetMin = startAtZero ? 0 : dataMin;
  let targetMax = dataMax;

  if (startAtZero) {
    if (targetMax <= 0) {
      targetMax = unit === 'phut_giay' ? 60 : unit === 'giay' ? 10 : 4;
    } else {
      targetMax = targetMax * 1.08;
    }
  } else if (Math.abs(dataMax - dataMin) < 1e-6) {
    const pad =
      unit === 'phut_giay'
        ? dataMax < 120
          ? 10
          : 20
        : unit === 'giay'
          ? dataMax > 30
            ? 2
            : 0.2
          : unit === 'met'
            ? dataMax >= 20
              ? 10
              : 0.2
            : 2;
    targetMin = Math.max(0, dataMin - pad);
    targetMax = dataMax + pad;
  } else {
    const span = dataMax - dataMin;
    const pad = span * 0.12;
    targetMin = Math.max(0, dataMin - pad);
    targetMax = dataMax + pad;
  }

  const ladder = STEP_LADDERS[unit] || [1, 2, 5, 10, 20, 50, 100];
  let chosenStep = ladder[ladder.length - 1];
  let minTick = 0;
  let maxTick = chosenStep * 4;

  for (const step of ladder) {
    const low = startAtZero ? 0 : Math.max(0, roundClean(Math.floor(targetMin / step + 1e-9) * step));
    let high = roundClean(Math.ceil(targetMax / step - 1e-9) * step);
    if (high <= low) high = roundClean(low + step * 4);
    const intervals = Math.round((high - low) / step);
    if (intervals >= 2 && intervals <= maxIntervals) {
      chosenStep = step;
      minTick = low;
      maxTick = high;
      break;
    }
    chosenStep = step;
    minTick = low;
    maxTick = high;
  }

  let intervals = Math.round((maxTick - minTick) / chosenStep);
  while (intervals > maxIntervals) {
    chosenStep = roundClean(chosenStep * 2);
    minTick = startAtZero
      ? 0
      : Math.max(0, roundClean(Math.floor(targetMin / chosenStep + 1e-9) * chosenStep));
    maxTick = roundClean(Math.ceil(targetMax / chosenStep - 1e-9) * chosenStep);
    if (maxTick <= minTick) maxTick = roundClean(minTick + chosenStep * 4);
    intervals = Math.round((maxTick - minTick) / chosenStep);
  }

  if (intervals < 2) {
    maxTick = roundClean(minTick + chosenStep * 2);
    intervals = 2;
  }

  const ticks: number[] = [];
  for (let i = 0; i <= intervals; i++) {
    ticks.push(roundClean(minTick + i * chosenStep));
  }

  return {
    domain: [minTick, maxTick],
    ticks,
    step: chosenStep,
  };
}

/**
 * Formats Y-axis tick labels with consistent precision matching the axis step.
 */
export function formatAxisTickValue(value: number, unit: MeasurementUnit, step: number): string {
  if (Number.isNaN(value)) return '';
  if (unit === 'dat_khong_dat') return value >= 1 ? 'Đạt' : 'K.Đạt';
  if (unit === 'phut_giay') {
    const totalSeconds = Math.round(value);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}'${secs.toString().padStart(2, '0')}`;
  }
  if (unit === 'giay') {
    if (step >= 1 && Number.isInteger(roundClean(value))) {
      return `${Math.round(value)}"0`;
    }
    return value.toFixed(1).replace('.', '"');
  }
  if (unit === 'met') {
    if (step >= 1) return `${Math.round(value)}m`;
    if (Math.abs(step * 10 - Math.round(step * 10)) < 1e-6) {
      return `${value.toFixed(1).replace('.', ',')}m`;
    }
    return `${value.toFixed(2).replace('.', ',')}m`;
  }
  return String(Math.round(value));
}

export function getMonthKey(date: string): string {
  return date && date.length >= 7 ? date.slice(0, 7) : '';
}

export function formatDateVi(date: string): string {
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, d] = date.split('-');
    return `${d}/${m}/${y}`;
  }
  return date || '—';
}

export function formatMonthLabel(monthKey: string): string {
  if (monthKey && /^\d{4}-\d{2}$/.test(monthKey)) {
    const [y, m] = monthKey.split('-');
    return `Tháng ${Number(m)}/${y}`;
  }
  return monthKey || '—';
}

export interface PeriodicRoundInfo {
  sessionId: string;
  monthKey: string;
  monthLabel: string;
  roundNumber: number;
  totalInMonth: number;
  shortLabel: string;
  fullLabel: string;
}

export interface PeriodicMonthRoundEntry {
  session: TestSession;
  roundNumber: number;
  shortLabel: string;
  dateVi: string;
}

export interface PeriodicMonthGroup {
  monthKey: string;
  monthLabel: string;
  rounds: PeriodicMonthRoundEntry[];
}

function sortSessionsChronologically(a: TestSession, b: TestSession): number {
  const byDate = a.date.localeCompare(b.date);
  if (byDate !== 0) return byDate;
  const byCreated = (a.createdAt || '').localeCompare(b.createdAt || '');
  if (byCreated !== 0) return byCreated;
  return a.id.localeCompare(b.id);
}

/**
 * Computes the 1-based monthly round ordinal (Lần 1, Lần 2, ...) for every
 * periodic ('dinh_ky') session strictly based on its date within its YYYY-MM month.
 */
export function computePeriodicMonthlyOrdinals(
  sessions: TestSession[]
): Map<string, PeriodicRoundInfo> {
  const byMonth = new Map<string, TestSession[]>();
  for (const s of sessions) {
    if (s.sessionType !== 'dinh_ky') continue;
    const mk = getMonthKey(s.date);
    if (!mk) continue;
    const list = byMonth.get(mk) || [];
    list.push(s);
    byMonth.set(mk, list);
  }

  const result = new Map<string, PeriodicRoundInfo>();
  for (const [monthKey, list] of byMonth.entries()) {
    const sorted = [...list].sort(sortSessionsChronologically);
    const monthLabel = formatMonthLabel(monthKey);
    const totalInMonth = sorted.length;
    sorted.forEach((ses, idx) => {
      const roundNumber = idx + 1;
      const shortLabel = `Lần ${roundNumber}`;
      result.set(ses.id, {
        sessionId: ses.id,
        monthKey,
        monthLabel,
        roundNumber,
        totalInMonth,
        shortLabel,
        fullLabel: `Định kỳ ${monthLabel} — ${shortLabel}`,
      });
    });
  }

  return result;
}

/**
 * Predicts what monthly round number a new or edited periodic ('dinh_ky') session
 * will receive based on the selected date.
 */
export function predictPeriodicRoundForDraft(
  sessions: TestSession[],
  draftDate: string,
  editingSessionId?: string | null
): {
  monthKey: string;
  monthLabel: string;
  roundNumber: number;
  totalInMonth: number;
  suggestedTitle: string;
} {
  const monthKey = getMonthKey(draftDate);
  const monthLabel = formatMonthLabel(monthKey);
  if (!monthKey) {
    return {
      monthKey: '',
      monthLabel: '',
      roundNumber: 1,
      totalInMonth: 1,
      suggestedTitle: 'Kiểm tra thể lực định kỳ',
    };
  }

  const draftId = editingSessionId || '__draft__';
  const existing = sessions.filter(
    (s) =>
      s.sessionType === 'dinh_ky' &&
      getMonthKey(s.date) === monthKey &&
      s.id !== editingSessionId
  );

  const synthetic: TestSession = {
    id: draftId,
    title: '',
    sessionType: 'dinh_ky',
    date: draftDate,
    location: '',
    status: 'scheduled',
    unitScope: 'all',
    standardSetId: '',
    notes: '',
    createdBy: '',
    createdAt: editingSessionId
      ? sessions.find((s) => s.id === editingSessionId)?.createdAt || '9999-12-31T23:59:59Z'
      : '9999-12-31T23:59:59Z',
  };

  const combined = [...existing, synthetic].sort(sortSessionsChronologically);
  const roundNumber = combined.findIndex((s) => s.id === draftId) + 1;
  const totalInMonth = combined.length;

  return {
    monthKey,
    monthLabel,
    roundNumber,
    totalInMonth,
    suggestedTitle: `Kiểm tra thể lực định kỳ ${monthLabel} — Lần ${roundNumber}`,
  };
}

/**
 * Groups all periodic ('dinh_ky') sessions by month (newest month first),
 * with rounds sorted chronologically inside each month (Lần 1, Lần 2, ...).
 */
export function getPeriodicMonthGroups(sessions: TestSession[]): PeriodicMonthGroup[] {
  const byMonth = new Map<string, TestSession[]>();
  for (const s of sessions) {
    if (s.sessionType !== 'dinh_ky') continue;
    const mk = getMonthKey(s.date);
    if (!mk) continue;
    const list = byMonth.get(mk) || [];
    list.push(s);
    byMonth.set(mk, list);
  }

  const monthKeys = [...byMonth.keys()].sort((a, b) => b.localeCompare(a));
  return monthKeys.map((monthKey) => {
    const sorted = [...(byMonth.get(monthKey) || [])].sort(sortSessionsChronologically);
    return {
      monthKey,
      monthLabel: formatMonthLabel(monthKey),
      rounds: sorted.map((session, idx) => ({
        session,
        roundNumber: idx + 1,
        shortLabel: `Lần ${idx + 1}`,
        dateVi: formatDateVi(session.date),
      })),
    };
  });
}


