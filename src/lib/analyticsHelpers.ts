import {
  GRADE_LABELS,
  evaluateOverallSoldierGrade,
  formatAverageMeasurementValue,
  formatDateVi,
} from '../shared/scoring.ts';
import type {
  Exercise,
  GradeLevel,
  MeasurementUnit,
  Soldier,
  SystemSettings,
  TestResult,
  TestSession,
  Unit,
} from '../shared/types.ts';

const GRADE_RANK: Record<GradeLevel, number> = {
  gioi: 4,
  kha: 3,
  dat: 2,
  khong_dat: 1,
  mien: 0,
  chua_nhap: 0,
};

export interface UnitEmulationRow {
  rank: number | null;
  unit: Unit;
  parentName: string | null;
  total: number;
  tested: number;
  passed: number;
  gioi: number;
  kha: number;
  dat: number;
  khongDat: number;
  mien: number;
  chuaNhap: number;
  passRate: number;
  goodRate: number;
  gioiRate: number;
  avgScore: number;
}

export function computeUnitEmulationRanking(params: {
  units: Unit[];
  soldiers: Soldier[];
  exercises: Exercise[];
  results: TestResult[];
  targetSessionId: string | null;
  level: 'company' | 'platoon';
  companyFilterId: string;
}): UnitEmulationRow[] {
  const {units, soldiers, exercises, results, targetSessionId, level, companyFilterId} = params;
  const unitMap = new Map(units.map((u) => [u.id, u]));

  const targetUnits = units.filter((u) => {
    if (u.type !== level) return false;
    if (level === 'platoon' && companyFilterId !== 'all') {
      return u.parentId === companyFilterId;
    }
    return true;
  });

  const sesResults = targetSessionId
    ? results.filter((r) => r.sessionId === targetSessionId)
    : [];

  const resBySoldier = new Map<string, TestResult[]>();
  for (const r of sesResults) {
    const arr = resBySoldier.get(r.soldierId) || [];
    arr.push(r);
    resBySoldier.set(r.soldierId, arr);
  }

  const rows: UnitEmulationRow[] = targetUnits.map((unit) => {
    const unitSoldiers = soldiers.filter((s) =>
      level === 'company' ? s.companyId === unit.id : s.platoonId === unit.id
    );

    let gioi = 0;
    let kha = 0;
    let dat = 0;
    let khongDat = 0;
    let mien = 0;
    let chuaNhap = 0;
    let scoreSum = 0;

    for (const s of unitSoldiers) {
      const ev = evaluateOverallSoldierGrade(s, resBySoldier.get(s.id) || [], exercises);
      if (ev.grade === 'gioi') {
        gioi++;
        scoreSum += ev.avgScore;
      } else if (ev.grade === 'kha') {
        kha++;
        scoreSum += ev.avgScore;
      } else if (ev.grade === 'dat') {
        dat++;
        scoreSum += ev.avgScore;
      } else if (ev.grade === 'khong_dat') {
        khongDat++;
        scoreSum += ev.avgScore;
      } else if (ev.grade === 'mien') {
        mien++;
      } else {
        chuaNhap++;
      }
    }

    const tested = gioi + kha + dat + khongDat;
    const passed = gioi + kha + dat;
    const passRate = tested > 0 ? Math.round((passed / tested) * 1000) / 10 : 0;
    const goodRate = tested > 0 ? Math.round(((gioi + kha) / tested) * 1000) / 10 : 0;
    const gioiRate = tested > 0 ? Math.round((gioi / tested) * 1000) / 10 : 0;
    const avgScore = tested > 0 ? Math.round((scoreSum / tested) * 100) / 100 : 0;

    return {
      rank: null,
      unit,
      parentName: unit.parentId ? unitMap.get(unit.parentId)?.name || null : null,
      total: unitSoldiers.length,
      tested,
      passed,
      gioi,
      kha,
      dat,
      khongDat,
      mien,
      chuaNhap,
      passRate,
      goodRate,
      gioiRate,
      avgScore,
    };
  });

  rows.sort((a, b) => {
    if (a.tested === 0 && b.tested === 0) return a.unit.name.localeCompare(b.unit.name, 'vi');
    if (a.tested === 0) return 1;
    if (b.tested === 0) return -1;
    if (b.passRate !== a.passRate) return b.passRate - a.passRate;
    if (b.goodRate !== a.goodRate) return b.goodRate - a.goodRate;
    if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
    return a.unit.name.localeCompare(b.unit.name, 'vi');
  });

  let currentRank = 1;
  for (const row of rows) {
    if (row.tested > 0) {
      row.rank = currentRank++;
    }
  }

  return rows;
}

export interface ExerciseDeltaComparison {
  exercise: Exercise;
  testedA: number;
  testedB: number;
  avgDisplayA: string;
  avgDisplayB: string;
  deltaLabel: string;
  trend: 'improved' | 'declined' | 'stable';
  passRateA: number | null;
  passRateB: number | null;
  passRateDelta: number | null;
}

export interface SoldierMoverRow {
  soldier: Soldier;
  gradeA: GradeLevel;
  gradeB: GradeLevel;
  avgScoreA: number;
  avgScoreB: number;
  scoreDelta: number;
  improvedCount: number;
  declinedCount: number;
  highlight: string;
}

export interface SessionComparisonResult {
  matchedSoldiers: number;
  testedA: number;
  testedB: number;
  passRateA: number;
  passRateB: number;
  passRateDelta: number;
  goodRateA: number;
  goodRateB: number;
  goodRateDelta: number;
  gioiRateA: number;
  gioiRateB: number;
  gioiRateDelta: number;
  upgradedCount: number;
  downgradedCount: number;
  unchangedCount: number;
  exerciseDeltas: ExerciseDeltaComparison[];
  topImproved: SoldierMoverRow[];
  topDeclined: SoldierMoverRow[];
}

function formatRawDelta(
  diff: number,
  unit: MeasurementUnit,
  direction: Exercise['direction']
): {label: string; trend: 'improved' | 'declined' | 'stable'} {
  const abs = Math.abs(diff);
  const epsilon = unit === 'lan' ? 0.15 : unit === 'met' ? 0.03 : 0.05;
  if (abs < epsilon) {
    return {label: 'Giữ nguyên', trend: 'stable'};
  }

  const isImproved = direction === 'lower_better' ? diff < 0 : diff > 0;
  const trend = isImproved ? 'improved' : 'declined';

  if (unit === 'giay' || unit === 'phut_giay') {
    const formatted = abs.toFixed(1).replace('.', ',');
    return {
      label: isImproved ? `nhanh hơn ${formatted}s` : `chậm hơn ${formatted}s`,
      trend,
    };
  }
  if (unit === 'lan') {
    const formatted = abs.toFixed(1).replace('.', ',').replace(/,0$/, '');
    return {
      label: isImproved ? `+${formatted} lần` : `-${formatted} lần`,
      trend,
    };
  }
  if (unit === 'met') {
    const formatted = abs.toFixed(2).replace('.', ',');
    return {
      label: isImproved ? `+${formatted}m` : `-${formatted}m`,
      trend,
    };
  }
  return {
    label: isImproved ? 'Cải thiện' : 'Giảm',
    trend,
  };
}

export function computeSessionComparison(params: {
  sessionA: TestSession;
  sessionB: TestSession;
  soldiers: Soldier[];
  exercises: Exercise[];
  results: TestResult[];
}): SessionComparisonResult {
  const {sessionA, sessionB, soldiers, exercises, results} = params;
  const soldierIds = new Set(soldiers.map((s) => s.id));

  const resA = results.filter((r) => r.sessionId === sessionA.id && soldierIds.has(r.soldierId));
  const resB = results.filter((r) => r.sessionId === sessionB.id && soldierIds.has(r.soldierId));

  const bySoldierA = new Map<string, TestResult[]>();
  const bySoldierB = new Map<string, TestResult[]>();
  for (const r of resA) {
    const arr = bySoldierA.get(r.soldierId) || [];
    arr.push(r);
    bySoldierA.set(r.soldierId, arr);
  }
  for (const r of resB) {
    const arr = bySoldierB.get(r.soldierId) || [];
    arr.push(r);
    bySoldierB.set(r.soldierId, arr);
  }

  let testedA = 0;
  let passedA = 0;
  let goodA = 0;
  let gioiA = 0;

  let testedB = 0;
  let passedB = 0;
  let goodB = 0;
  let gioiB = 0;

  let matchedSoldiers = 0;
  let upgradedCount = 0;
  let downgradedCount = 0;
  let unchangedCount = 0;

  const movers: SoldierMoverRow[] = [];

  for (const s of soldiers) {
    const listA = bySoldierA.get(s.id) || [];
    const listB = bySoldierB.get(s.id) || [];
    const evA = evaluateOverallSoldierGrade(s, listA, exercises);
    const evB = evaluateOverallSoldierGrade(s, listB, exercises);

    const validA = GRADE_RANK[evA.grade] > 0;
    const validB = GRADE_RANK[evB.grade] > 0;

    if (validA) {
      testedA++;
      if (evA.grade !== 'khong_dat') passedA++;
      if (evA.grade === 'gioi' || evA.grade === 'kha') goodA++;
      if (evA.grade === 'gioi') gioiA++;
    }
    if (validB) {
      testedB++;
      if (evB.grade !== 'khong_dat') passedB++;
      if (evB.grade === 'gioi' || evB.grade === 'kha') goodB++;
      if (evB.grade === 'gioi') gioiB++;
    }

    if (validA && validB) {
      matchedSoldiers++;
      const rankDiff = GRADE_RANK[evB.grade] - GRADE_RANK[evA.grade];
      if (rankDiff > 0) upgradedCount++;
      else if (rankDiff < 0) downgradedCount++;
      else unchangedCount++;

      const mapA = new Map(listA.map((r) => [r.exerciseId, r]));
      const mapB = new Map(listB.map((r) => [r.exerciseId, r]));
      let improvedCount = 0;
      let declinedCount = 0;
      let bestExLabel = '';
      let worstExLabel = '';
      let bestExScore = 0;
      let worstExScore = 0;

      for (const ex of exercises) {
        const ra = mapA.get(ex.id);
        const rb = mapB.get(ex.id);
        if (!ra || !rb || ra.isExempt || rb.isExempt || ra.rawValue === null || rb.rawValue === null) {
          continue;
        }
        const rawDiff = rb.rawValue - ra.rawValue;
        const {label, trend} = formatRawDelta(rawDiff, ex.unit, ex.direction);
        if (trend === 'improved') {
          improvedCount++;
          const normMag = Math.abs(rawDiff) / Math.max(1, Math.abs(ra.rawValue));
          if (normMag > bestExScore) {
            bestExScore = normMag;
            bestExLabel = `${ex.name}: ${label}`;
          }
        } else if (trend === 'declined') {
          declinedCount++;
          const normMag = Math.abs(rawDiff) / Math.max(1, Math.abs(ra.rawValue));
          if (normMag > worstExScore) {
            worstExScore = normMag;
            worstExLabel = `${ex.name}: ${label}`;
          }
        }
      }

      const scoreDelta = Math.round((evB.avgScore - evA.avgScore) * 100) / 100;
      const highlight =
        scoreDelta >= 0 && improvedCount >= declinedCount
          ? bestExLabel || (rankDiff > 0 ? `${GRADE_LABELS[evA.grade]} → ${GRADE_LABELS[evB.grade]}` : 'Duy trì ổn định')
          : worstExLabel || (rankDiff < 0 ? `${GRADE_LABELS[evA.grade]} → ${GRADE_LABELS[evB.grade]}` : 'Cần theo dõi');

      movers.push({
        soldier: s,
        gradeA: evA.grade,
        gradeB: evB.grade,
        avgScoreA: evA.avgScore,
        avgScoreB: evB.avgScore,
        scoreDelta,
        improvedCount,
        declinedCount,
        highlight,
      });
    }
  }

  const exerciseDeltas: ExerciseDeltaComparison[] = exercises.map((ex) => {
    const exA = resA.filter((r) => r.exerciseId === ex.id && !r.isExempt && r.rawValue !== null);
    const exB = resB.filter((r) => r.exerciseId === ex.id && !r.isExempt && r.rawValue !== null);

    const avgA =
      exA.length > 0 ? exA.reduce((acc, r) => acc + (r.rawValue ?? 0), 0) / exA.length : null;
    const avgB =
      exB.length > 0 ? exB.reduce((acc, r) => acc + (r.rawValue ?? 0), 0) / exB.length : null;

    const passRateA =
      exA.length > 0
        ? Math.round((exA.filter((r) => r.grade !== 'khong_dat').length / exA.length) * 1000) / 10
        : null;
    const passRateB =
      exB.length > 0
        ? Math.round((exB.filter((r) => r.grade !== 'khong_dat').length / exB.length) * 1000) / 10
        : null;

    let deltaLabel = '—';
    let trend: 'improved' | 'declined' | 'stable' = 'stable';
    if (avgA !== null && avgB !== null) {
      if (ex.direction === 'pass_fail' || ex.unit === 'dat_khong_dat') {
        const pd = (passRateB ?? 0) - (passRateA ?? 0);
        if (Math.abs(pd) < 0.2) {
          deltaLabel = 'Giữ nguyên';
        } else {
          trend = pd > 0 ? 'improved' : 'declined';
          deltaLabel = `${pd > 0 ? '+' : ''}${pd.toFixed(1).replace('.', ',')}% đạt`;
        }
      } else {
        const res = formatRawDelta(avgB - avgA, ex.unit, ex.direction);
        deltaLabel = res.label;
        trend = res.trend;
      }
    }

    return {
      exercise: ex,
      testedA: exA.length,
      testedB: exB.length,
      avgDisplayA: formatAverageMeasurementValue(avgA, ex.unit),
      avgDisplayB: formatAverageMeasurementValue(avgB, ex.unit),
      deltaLabel,
      trend,
      passRateA,
      passRateB,
      passRateDelta:
        passRateA !== null && passRateB !== null
          ? Math.round((passRateB - passRateA) * 10) / 10
          : null,
    };
  });

  const topImproved = [...movers]
    .filter((m) => m.scoreDelta > 0 || GRADE_RANK[m.gradeB] > GRADE_RANK[m.gradeA] || m.improvedCount > m.declinedCount)
    .sort((a, b) => {
      const rankDeltaB = GRADE_RANK[b.gradeB] - GRADE_RANK[b.gradeA];
      const rankDeltaA = GRADE_RANK[a.gradeB] - GRADE_RANK[a.gradeA];
      if (b.scoreDelta !== a.scoreDelta) return b.scoreDelta - a.scoreDelta;
      if (rankDeltaB !== rankDeltaA) return rankDeltaB - rankDeltaA;
      return b.improvedCount - a.improvedCount;
    })
    .slice(0, 5);

  const topDeclined = [...movers]
    .filter((m) => m.scoreDelta < 0 || GRADE_RANK[m.gradeB] < GRADE_RANK[m.gradeA] || m.declinedCount > m.improvedCount)
    .sort((a, b) => {
      const rankDeltaA = GRADE_RANK[a.gradeB] - GRADE_RANK[a.gradeA];
      const rankDeltaB = GRADE_RANK[b.gradeB] - GRADE_RANK[b.gradeA];
      if (a.scoreDelta !== b.scoreDelta) return a.scoreDelta - b.scoreDelta;
      if (rankDeltaA !== rankDeltaB) return rankDeltaA - rankDeltaB;
      return b.declinedCount - a.declinedCount;
    })
    .slice(0, 5);

  const calcRate = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);
  const passRateA = calcRate(passedA, testedA);
  const passRateB = calcRate(passedB, testedB);
  const goodRateA = calcRate(goodA, testedA);
  const goodRateB = calcRate(goodB, testedB);
  const gioiRateA = calcRate(gioiA, testedA);
  const gioiRateB = calcRate(gioiB, testedB);

  return {
    matchedSoldiers,
    testedA,
    testedB,
    passRateA,
    passRateB,
    passRateDelta: Math.round((passRateB - passRateA) * 10) / 10,
    goodRateA,
    goodRateB,
    goodRateDelta: Math.round((goodRateB - goodRateA) * 10) / 10,
    gioiRateA,
    gioiRateB,
    gioiRateDelta: Math.round((gioiRateB - gioiRateA) * 10) / 10,
    upgradedCount,
    downgradedCount,
    unchangedCount,
    exerciseDeltas,
    topImproved,
    topDeclined,
  };
}

export interface BriefingSummaryParams {
  settings: SystemSettings;
  periodTitle: string;
  dateLabel: string;
  standardSetName: string;
  scopeLabel: string;
  kpi: {
    total: number;
    tested: number;
    passed: number;
    passRate: number;
    goodRate: number;
    gioi: number;
    gioiRate: number;
    kha: number;
    khaRate: number;
    dat: number;
    khongDat: number;
    mien: number;
    chuaNhap: number;
  };
  unitRanking: UnitEmulationRow[];
  exerciseItems: Array<{
    exercise: Exercise;
    tested: number;
    passed: number;
    passRate: number;
    gioiRate: number;
    avgDisplay: string;
  }>;
  failedSoldiers: Array<{
    fullName: string;
    rank: string;
    unitName: string;
  }>;
}

export function generateMilitaryBriefingText(params: BriefingSummaryParams): string {
  const {
    settings,
    periodTitle,
    dateLabel,
    standardSetName,
    scopeLabel,
    kpi,
    unitRanking,
    exerciseItems,
    failedSoldiers,
  } = params;

  const fmtPct = (v: number) => `${v.toFixed(1).replace('.', ',')}%`;
  const target = settings.passRateTarget;
  const targetDelta = Math.round((kpi.passRate - target) * 10) / 10;
  const targetAssessment =
    kpi.tested === 0
      ? 'Chưa có số liệu kiểm tra.'
      : kpi.passRate >= target
        ? `ĐẠT VÀ VƯỢT CHỈ TIÊU (+${targetDelta.toFixed(1).replace('.', ',')}% so với chỉ tiêu ≥ ${target}%).`
        : `CHƯA ĐẠT CHỈ TIÊU (còn thiếu ${Math.abs(targetDelta).toFixed(1).replace('.', ',')}% so với chỉ tiêu ≥ ${target}%).`;

  const lines: string[] = [];
  lines.push(`BÁO CÁO TÓM TẮT KẾT QUẢ KIỂM TRA THỂ LỰC QUÂN NHÂN`);
  lines.push(`Đơn vị: ${settings.unitName} (${settings.parentUnitName})`);
  lines.push(`Kỳ kiểm tra: ${periodTitle} — Ngày: ${dateLabel}`);
  lines.push(`Phạm vi thống kê: ${scopeLabel} | Bộ tiêu chuẩn: ${standardSetName}`);
  lines.push('');

  lines.push('1. TỔNG QUAN QUÂN SỐ & KẾT QUẢ CHUNG');
  lines.push(
    `- Quân số tham gia kiểm tra: ${kpi.tested}/${kpi.total} đồng chí` +
      `${kpi.mien > 0 ? ` (Miễn kiểm tra: ${kpi.mien})` : ''}` +
      `${kpi.chuaNhap > 0 ? ` (Chưa chấm: ${kpi.chuaNhap})` : ''}.`
  );
  lines.push(
    `- Tỷ lệ Đạt yêu cầu: ${kpi.passed}/${kpi.tested} (${fmtPct(kpi.passRate)}) — ${targetAssessment}`
  );
  lines.push(
    `- Cơ cấu xếp loại: Giỏi ${kpi.gioi} đ/c (${fmtPct(kpi.gioiRate)}), Khá ${kpi.kha} đ/c (${fmtPct(kpi.khaRate)}), Đạt ${kpi.dat} đ/c, Không đạt ${kpi.khongDat} đ/c. Tổng Khá – Giỏi đạt ${fmtPct(kpi.goodRate)}.`
  );
  lines.push('');

  const scoredUnits = unitRanking.filter((u) => u.tested > 0);
  if (scoredUnits.length >= 2) {
    const leader = scoredUnits[0];
    const trailing = scoredUnits[scoredUnits.length - 1];
    lines.push('2. ĐÁNH GIÁ THI ĐUA CÁC ĐƠN VỊ');
    lines.push(
      `- Đơn vị dẫn đầu: ${leader.unit.name}${leader.parentName ? ` (${leader.parentName})` : ''} — Đạt ${fmtPct(leader.passRate)}, Khá–Giỏi ${fmtPct(leader.goodRate)}, ĐTB ${leader.avgScore.toFixed(2).replace('.', ',')}.`
    );
    lines.push(
      `- Đơn vị cần tập trung bồi dưỡng: ${trailing.unit.name}${trailing.parentName ? ` (${trailing.parentName})` : ''} — Đạt ${fmtPct(trailing.passRate)}, Khá–Giỏi ${fmtPct(trailing.goodRate)}${trailing.khongDat > 0 ? ` (còn ${trailing.khongDat} đ/c chưa đạt)` : ''}.`
    );
    lines.push('');
  }

  const scoredExercises = exerciseItems.filter((x) => x.tested > 0);
  if (scoredExercises.length > 0) {
    const strongest = [...scoredExercises]
      .sort((a, b) => b.passRate - a.passRate || b.gioiRate - a.gioiRate)
      .slice(0, 3);
    const weakest = [...scoredExercises]
      .sort((a, b) => a.passRate - b.passRate || a.gioiRate - b.gioiRate)
      .slice(0, 3);

    lines.push('3. PHÂN TÍCH CHUYÊN MÔN CÁC NỘI DUNG KIỂM TRA');
    lines.push(
      `- 3 nội dung thế mạnh: ${strongest
        .map((x) => `${x.exercise.name} (${fmtPct(x.passRate)} đạt, TB ${x.avgDisplay})`)
        .join('; ')}.`
    );
    lines.push(
      `- 3 nội dung cần chú ý rèn luyện: ${weakest
        .map((x) => `${x.exercise.name} (${fmtPct(x.passRate)} đạt, TB ${x.avgDisplay})`)
        .join('; ')}.`
    );
    lines.push('');
  }

  lines.push('4. KIẾN NGHỊ HUẤN LUYỆN & TÁI KIỂM TRA');
  if (failedSoldiers.length === 0) {
    lines.push(
      '- Toàn bộ quân số tham gia kiểm tra đều đạt yêu cầu. Duy trì nền nếp thể dục sáng, thể thao chiều và tập trung nâng tỷ lệ đạt Giỏi ở các nội dung sức bền, vượt vật cản.'
    );
  } else {
    const previewList = failedSoldiers
      .slice(0, 8)
      .map((s) => `${s.rank} ${s.fullName} (${s.unitName})`)
      .join(', ');
    const moreSuffix =
      failedSoldiers.length > 8 ? ` và ${failedSoldiers.length - 8} đồng chí khác` : '';
    lines.push(
      `- Tổ chức huấn luyện bổ trợ ngoài giờ và lập kế hoạch tái kiểm tra đối với ${failedSoldiers.length} đồng chí chưa đạt: ${previewList}${moreSuffix}.`
    );
    const weakTarget = scoredExercises
      .filter((x) => x.passRate < target)
      .sort((a, b) => a.passRate - b.passRate)
      .slice(0, 2)
      .map((x) => x.exercise.name);
    if (weakTarget.length > 0) {
      lines.push(
        `- Chỉ huy các Đại đội/Trung đội tăng cường phụ đạo kỹ thuật và thể lực chuyên biệt cho nội dung: ${weakTarget.join(', ')}.`
      );
    }
  }

  lines.push('');
  lines.push(`(Tổng hợp tự động từ Phần mềm Quản lý Thể lực — ${formatDateVi(new Date().toISOString().slice(0, 10))})`);
  return lines.join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for HTTP LAN origins
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
