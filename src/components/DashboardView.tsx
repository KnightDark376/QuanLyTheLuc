import React, {useMemo, useState} from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Award,
  Calendar,
  ClipboardEdit,
  HeartPulse,
  TrendingDown,
  Users,
} from 'lucide-react';
import {
  GRADE_LABELS,
  HEALTH_CATEGORY_LABELS,
  analyzeSoldierProgression,
  computePeriodicMonthlyOrdinals,
  evaluateOverallSoldierGrade,
  formatAverageMeasurementValue,
  formatDateVi,
} from '../shared/scoring.ts';
import type {
  BootstrapSnapshot,
  Exercise,
  GradeLevel,
  Soldier,
} from '../shared/types.ts';

const COMPANY_LINE_COLORS = [
  '#1F6B3B',
  '#1D5B8C',
  '#B91C1C',
  '#C6942D',
  '#6D28D9',
  '#0F766E',
];

interface CompanyExerciseCell {
  tested: number;
  passed: number;
  good: number;
  passRate: number | null;
  goodRate: number | null;
  avgDisplay: string;
}

interface ExerciseCompanyLinePoint {
  exerciseId: string;
  exerciseName: string;
  category: string;
  unitPassRate: number | null;
  unitGoodRate: number | null;
  unitAvgDisplay: string;
  unitCount: number;
  companyMeta: Record<string, CompanyExerciseCell>;
  [key: string]: unknown;
}

interface DashboardViewProps {
  data: BootstrapSnapshot;
  canEdit: boolean;
  onNavigate: (tab: string) => void;
  onSelectSoldier: (soldier: Soldier) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  canEdit,
  onNavigate,
  onSelectSoldier,
}) => {
  const scoredSessions = useMemo(
    () => data.sessions.filter((s) => s.status === 'active' || s.status === 'completed'),
    [data.sessions]
  );

  const periodicOrdinals = useMemo(
    () => computePeriodicMonthlyOrdinals(data.sessions),
    [data.sessions]
  );

  const standardSetMap = useMemo(
    () => new Map((data.standardSets || []).map((s) => [s.id, s.name])),
    [data.standardSets]
  );

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    data.sessions.find((s) => s.status === 'active')?.id ||
      scoredSessions[0]?.id ||
      data.sessions[0]?.id ||
      ''
  );
  const [companyChartMode, setCompanyChartMode] = useState<'percent' | 'count'>('percent');
  const [hoveredCompanyId, setHoveredCompanyId] = useState<string | null>(null);
  const [exerciseLineMetric, setExerciseLineMetric] = useState<'passRate' | 'goodRate'>('passRate');
  const [exerciseLineCategory, setExerciseLineCategory] = useState<string>('all');

  const activeSession = useMemo(
    () =>
      data.sessions.find((s) => s.id === selectedSessionId) ||
      data.sessions.find((s) => s.status === 'active') ||
      scoredSessions[0] ||
      data.sessions[0],
    [data.sessions, scoredSessions, selectedSessionId]
  );

  const activeStandardSetName = activeSession
    ? standardSetMap.get(activeSession.standardSetId) || 'Tiêu chuẩn mặc định'
    : '';
  const activePeriodicInfo = activeSession ? periodicOrdinals.get(activeSession.id) : undefined;

  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);
  const exerciseMap = useMemo(
    () => new Map(data.exercises.map((e) => [e.id, e])),
    [data.exercises]
  );

  const metrics = useMemo(() => {
    const sessionResults = activeSession
      ? data.results.filter((r) => r.sessionId === activeSession.id)
      : [];

    const bySoldier = new Map<string, typeof sessionResults>();
    for (const r of sessionResults) {
      const list = bySoldier.get(r.soldierId) || [];
      list.push(r);
      bySoldier.set(r.soldierId, list);
    }

    const gradeCounts: Record<GradeLevel, number> = {
      gioi: 0,
      kha: 0,
      dat: 0,
      khong_dat: 0,
      mien: 0,
      chua_nhap: 0,
    };

    const soldierEvaluations: Array<{
      soldier: Soldier;
      grade: GradeLevel;
      avgScore: number;
      failedExercises: Array<{name: string; display: string}>;
      decliningCount: number;
      isDecliningOverall: boolean;
    }> = [];

    for (const s of data.soldiers) {
      const sRes = bySoldier.get(s.id) || [];
      const ev = evaluateOverallSoldierGrade(s, sRes, data.exercises);
      gradeCounts[ev.grade]++;

      const failedExercises = sRes
        .filter((r) => !r.isExempt && r.grade === 'khong_dat')
        .map((r) => ({
          name: exerciseMap.get(r.exerciseId)?.name || r.exerciseId,
          display: r.displayValue || '—',
        }));

      const prog = analyzeSoldierProgression(s, data.sessions, data.results, data.exercises);
      const decliningCount = prog.exerciseProgressions.filter(
        (p) => p.points.length >= 2 && p.trend === 'declined'
      ).length;

      soldierEvaluations.push({
        soldier: s,
        grade: ev.grade,
        avgScore: ev.avgScore,
        failedExercises,
        decliningCount,
        isDecliningOverall: prog.overallTrend === 'declined',
      });
    }

    const testedCount =
      gradeCounts.gioi + gradeCounts.kha + gradeCounts.dat + gradeCounts.khong_dat;
    const passedCount = gradeCounts.gioi + gradeCounts.kha + gradeCounts.dat;
    const goodCount = gradeCounts.gioi + gradeCounts.kha;

    const passRate = testedCount > 0 ? Math.round((passedCount / testedCount) * 1000) / 10 : 0;
    const goodRate = testedCount > 0 ? Math.round((goodCount / testedCount) * 1000) / 10 : 0;

    // 5-Tiêu chuẩn category breakdown across all exercises in active session
    const categoryOrder: string[] = [];
    const byCategory = new Map<string, Exercise[]>();
    for (const ex of data.exercises) {
      const cat = ex.category || 'Nội dung khác';
      if (!byCategory.has(cat)) {
        categoryOrder.push(cat);
        byCategory.set(cat, []);
      }
      byCategory.get(cat)!.push(ex);
    }

    const categoryCards = categoryOrder.map((category) => {
      const exList = byCategory.get(category) || [];
      const exIds = new Set(exList.map((e) => e.id));
      const catResults = sessionResults.filter(
        (r) => exIds.has(r.exerciseId) && !r.isExempt && r.rawValue !== null
      );
      const totalAttempts = catResults.length;
      const passedAttempts = catResults.filter((r) => r.grade !== 'khong_dat').length;
      const gioiAttempts = catResults.filter((r) => r.grade === 'gioi').length;

      let weakestExercise: {name: string; passRate: number} | null = null;
      for (const ex of exList) {
        const er = catResults.filter((r) => r.exerciseId === ex.id);
        if (er.length === 0) continue;
        const p = Math.round((er.filter((r) => r.grade !== 'khong_dat').length / er.length) * 100);
        if (!weakestExercise || p < weakestExercise.passRate) {
          weakestExercise = {name: ex.name, passRate: p};
        }
      }

      return {
        category,
        exerciseCount: exList.length,
        totalAttempts,
        passRate:
          totalAttempts > 0 ? Math.round((passedAttempts / totalAttempts) * 1000) / 10 : 0,
        gioiRate:
          totalAttempts > 0 ? Math.round((gioiAttempts / totalAttempts) * 1000) / 10 : 0,
        weakestExercise,
      };
    });

    // Company comparison chart data (full company names + complete grade distribution)
    const companyChart = companies.map((comp) => {
      const compEvals = soldierEvaluations.filter((e) => e.soldier.companyId === comp.id);
      const gioi = compEvals.filter((e) => e.grade === 'gioi').length;
      const kha = compEvals.filter((e) => e.grade === 'kha').length;
      const dat = compEvals.filter((e) => e.grade === 'dat').length;
      const khongDat = compEvals.filter((e) => e.grade === 'khong_dat').length;
      const mien = compEvals.filter((e) => e.grade === 'mien').length;
      const chuaNhap = compEvals.filter((e) => e.grade === 'chua_nhap').length;
      const tested = gioi + kha + dat + khongDat;
      const passed = gioi + kha + dat;
      const good = gioi + kha;
      const passRate = tested > 0 ? Math.round((passed / tested) * 1000) / 10 : 0;
      const goodRate = tested > 0 ? Math.round((good / tested) * 1000) / 10 : 0;
      return {
        id: comp.id,
        name: comp.name,
        commanderName: comp.commanderName,
        total: compEvals.length,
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
        meetsTarget: tested > 0 && passRate >= data.settings.passRateTarget,
      };
    });
    const maxCompanyTested = Math.max(1, ...companyChart.map((c) => c.tested));

    // Per-exercise line chart comparing all companies (full company names + real avg measurements)
    const soldierCompanyMap = new Map(data.soldiers.map((s) => [s.id, s.companyId]));
    const exerciseCompanyLines: ExerciseCompanyLinePoint[] = data.exercises.map((ex) => {
      const exResults = sessionResults.filter(
        (r) => r.exerciseId === ex.id && !r.isExempt && r.rawValue !== null
      );
      const unitCount = exResults.length;
      const unitPassed = exResults.filter((r) => r.grade !== 'khong_dat').length;
      const unitGood = exResults.filter((r) => r.grade === 'gioi' || r.grade === 'kha').length;
      const unitAvgRaw =
        unitCount > 0
          ? exResults.reduce((sum, r) => sum + (r.rawValue ?? 0), 0) / unitCount
          : null;

      const point: ExerciseCompanyLinePoint = {
        exerciseId: ex.id,
        exerciseName: ex.name,
        category: ex.category || 'Nội dung khác',
        unitPassRate: unitCount > 0 ? Math.round((unitPassed / unitCount) * 1000) / 10 : null,
        unitGoodRate: unitCount > 0 ? Math.round((unitGood / unitCount) * 1000) / 10 : null,
        unitAvgDisplay: formatAverageMeasurementValue(unitAvgRaw, ex.unit),
        unitCount,
        companyMeta: {},
      };

      for (const comp of companies) {
        const compExRes = exResults.filter((r) => soldierCompanyMap.get(r.soldierId) === comp.id);
        const tested = compExRes.length;
        const passed = compExRes.filter((r) => r.grade !== 'khong_dat').length;
        const good = compExRes.filter((r) => r.grade === 'gioi' || r.grade === 'kha').length;
        const passRate = tested > 0 ? Math.round((passed / tested) * 1000) / 10 : null;
        const goodRate = tested > 0 ? Math.round((good / tested) * 1000) / 10 : null;
        const avgRaw =
          tested > 0
            ? compExRes.reduce((sum, r) => sum + (r.rawValue ?? 0), 0) / tested
            : null;
        const avgDisplay = formatAverageMeasurementValue(avgRaw, ex.unit);

        point[`pass_${comp.id}`] = passRate;
        point[`good_${comp.id}`] = goodRate;
        point.companyMeta[comp.id] = {
          tested,
          passed,
          good,
          passRate,
          goodRate,
          avgDisplay,
        };
      }

      return point;
    });

    // Priority attention list: Chưa đạt first, then Tạm miễn / Miễn môn, then declining trend
    const attentionList = soldierEvaluations
      .filter(
        (e) =>
          e.grade === 'khong_dat' ||
          e.soldier.healthCategory === 'tam_mien' ||
          e.soldier.exemptExerciseIds.length > 0 ||
          e.isDecliningOverall
      )
      .sort((a, b) => {
        const priority = (x: typeof a) =>
          x.grade === 'khong_dat'
            ? 0
            : x.soldier.healthCategory === 'tam_mien' || x.soldier.exemptExerciseIds.length > 0
              ? 1
              : 2;
        return priority(a) - priority(b);
      })
      .slice(0, 10);

    return {
      totalSoldiers: data.soldiers.length,
      testedCount,
      passedCount,
      gradeCounts,
      passRate,
      goodRate,
      meetsUnitStandard: testedCount > 0 && passRate >= data.settings.passRateTarget,
      categoryCards,
      companyChart,
      maxCompanyTested,
      exerciseCompanyLines,
      attentionList,
    };
  }, [
    activeSession,
    companies,
    data.exercises,
    data.results,
    data.sessions,
    data.settings.passRateTarget,
    data.soldiers,
    exerciseMap,
  ]);

  const upcomingSessions = useMemo(
    () =>
      [...data.sessions]
        .filter((s) => s.status !== 'completed')
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 4),
    [data.sessions]
  );

  const filteredExerciseLines = useMemo(
    () =>
      exerciseLineCategory === 'all'
        ? metrics.exerciseCompanyLines
        : metrics.exerciseCompanyLines.filter((p) => p.category === exerciseLineCategory),
    [exerciseLineCategory, metrics.exerciseCompanyLines]
  );

  if (data.soldiers.length === 0) {
    return (
      <div className="bg-white border border-[#DDD0B1] rounded-lg p-10 text-center max-w-2xl mx-auto mt-8">
        <Users className="w-10 h-10 text-[#7C1D1B] mx-auto" />
        <h2 className="mt-4 font-display text-lg font-bold text-[#3A1B12]">
          Chưa có dữ liệu quân nhân trong đơn vị
        </h2>
        <p className="mt-2 text-sm text-[#6B4E3D]">
          Bắt đầu bằng cách tạo cơ cấu Đại đội/Trung đội và thêm hồ sơ quân nhân, hoặc nạp dữ liệu mẫu trong phần Cài đặt & Sao lưu.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          {canEdit && (
            <button
              onClick={() => onNavigate('roster')}
              className="px-4 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-sm font-medium rounded transition-colors cursor-pointer"
            >
              Thêm quân nhân đầu tiên
            </button>
          )}
          <button
            onClick={() => onNavigate('settings')}
            className="px-4 py-2 bg-white border border-[#DDD0B1] hover:bg-[#EDE2C6] text-[#3A1B12] text-sm font-medium rounded transition-colors cursor-pointer"
          >
            Mở Cài đặt & Sao lưu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Session Selector & Active Standard Set Bar */}
      <div className="space-y-3 pb-4 border-b border-[#DDD0B1]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#3A1B12]">
              Báo cáo chỉ huy toàn đơn vị
            </h2>
            <p className="text-xs text-[#6B4E3D] mt-0.5">
              {data.settings.parentUnitName} · {data.settings.unitName} · Chỉ tiêu đạt chuẩn ≥{' '}
              {data.settings.passRateTarget}%
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="dash-session" className="text-xs text-[#6B4E3D] whitespace-nowrap">
              Đợt kiểm tra:
            </label>
            <select
              id="dash-session"
              value={activeSession?.id || ''}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded text-[#3A1B12] focus:outline-none focus:border-[#7C1D1B]"
            >
              {data.sessions.map((s) => {
                const pInfo = periodicOrdinals.get(s.id);
                return (
                  <option key={s.id} value={s.id}>
                    {s.title} ({pInfo ? `${pInfo.shortLabel} ${pInfo.monthLabel} · ` : ''}
                    {formatDateVi(s.date)})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {activeSession && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FBF6E8] border border-[#E2D4B4] rounded-lg px-3.5 py-2 text-xs text-[#4A2F24]">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#7C1D1B] shrink-0" />
              <span>
                Bộ tiêu chuẩn áp dụng:{' '}
                <strong className="text-[#7C1D1B]">{activeStandardSetName}</strong>
              </span>
            </div>
            <span className="text-[#6B4E3D]">
              {activePeriodicInfo ? `${activePeriodicInfo.fullLabel} · ` : ''}
              Ngày <strong className="font-mono text-[#3A1B12]">{formatDateVi(activeSession.date)}</strong>
              {' · '}
              {data.exercises.length} nội dung kiểm tra
            </span>
          </div>
        )}
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DDD0B1] rounded-lg p-5">
          <p className="text-xs text-[#6B4E3D]">Quân số biên chế hiện tại</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono tabular-nums text-3xl font-semibold text-[#3A1B12]">
              {metrics.totalSoldiers}
            </span>
            <span className="text-xs text-[#6B4E3D]">{companies.length} Đại đội</span>
          </div>
          <p className="mt-2 text-xs text-[#6B4E3D] tabular-nums">
            Đã chấm điểm: {metrics.testedCount} · Miễn: {metrics.gradeCounts.mien}
            {metrics.gradeCounts.chua_nhap > 0 ? ` · Chưa nhập: ${metrics.gradeCounts.chua_nhap}` : ''}
          </p>
        </div>

        <div className="bg-white border border-[#DDD0B1] rounded-lg p-5">
          <p className="text-xs text-[#6B4E3D]">Tỷ lệ Đạt yêu cầu</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span
              className={`font-mono tabular-nums text-3xl font-semibold ${
                metrics.testedCount === 0
                  ? 'text-[#6B4E3D]'
                  : metrics.meetsUnitStandard
                    ? 'text-[#1F6B3B]'
                    : 'text-[#B91C1C]'
              }`}
            >
              {metrics.passRate.toFixed(1)}%
            </span>
            <span
              className={`text-xs font-medium ${
                metrics.testedCount === 0
                  ? 'text-[#6B4E3D]'
                  : metrics.meetsUnitStandard
                    ? 'text-[#1F6B3B]'
                    : 'text-[#B91C1C]'
              }`}
            >
              {metrics.testedCount === 0
                ? 'Chưa có điểm'
                : metrics.meetsUnitStandard
                  ? 'Đạt chuẩn đơn vị'
                  : 'Dưới chỉ tiêu'}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#6B4E3D] tabular-nums">
            {metrics.passedCount}/{metrics.testedCount} quân nhân đạt · Mốc {data.settings.passRateTarget}%
          </p>
        </div>

        <div className="bg-white border border-[#DDD0B1] rounded-lg p-5">
          <p className="text-xs text-[#6B4E3D]">Tỷ lệ Khá – Giỏi</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono tabular-nums text-3xl font-semibold text-[#3A1B12]">
              {metrics.goodRate.toFixed(1)}%
            </span>
            <span className="text-xs font-medium text-[#1F6B3B] tabular-nums">
              {metrics.gradeCounts.gioi} Giỏi
            </span>
          </div>
          <p className="mt-2 text-xs text-[#6B4E3D] tabular-nums">
            Khá: {metrics.gradeCounts.kha} · Đạt: {metrics.gradeCounts.dat} · Chưa đạt:{' '}
            {metrics.gradeCounts.khong_dat}
          </p>
        </div>

        <div className="bg-white border border-[#DDD0B1] rounded-lg p-5">
          <p className="text-xs text-[#6B4E3D]">Sức khỏe & Miễn giảm</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono tabular-nums text-3xl font-semibold text-[#3A1B12]">
              {
                data.soldiers.filter(
                  (s) => s.healthCategory === 'tam_mien' || s.exemptExerciseIds.length > 0
                ).length
              }
            </span>
            <span className="text-xs text-[#9A6700]">Đang theo dõi</span>
          </div>
          <p className="mt-2 text-xs text-[#6B4E3D] tabular-nums">
            Loại 1: {data.soldiers.filter((s) => s.healthCategory === 'loai_1').length} · Loại 2/3:{' '}
            {
              data.soldiers.filter(
                (s) => s.healthCategory === 'loai_2' || s.healthCategory === 'loai_3'
              ).length
            }
          </p>
        </div>
      </div>

      {/* 5-Tiêu chuẩn Performance Breakdown Strip */}
      {metrics.categoryCards.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#3A1B12] uppercase tracking-wide">
              Kết quả theo {metrics.categoryCards.length} nhóm tiêu chuẩn ({data.exercises.length} nội dung)
            </h3>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-[#7C1D1B] hover:underline flex items-center gap-1 cursor-pointer"
            >
              Xem chi tiết từng môn
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {metrics.categoryCards.map((cat) => {
              const meetsCat =
                cat.totalAttempts > 0 && cat.passRate >= data.settings.passRateTarget;
              return (
                <div
                  key={cat.category}
                  className="bg-white border border-[#DDD0B1] rounded-lg p-3.5 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-xs font-bold text-[#3A1B12] truncate">{cat.category}</p>
                      <span className="text-[11px] font-mono text-[#856A56] shrink-0">
                        {cat.exerciseCount} môn
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between">
                      <span
                        className={`font-mono tabular-nums text-xl font-bold ${
                          cat.totalAttempts === 0
                            ? 'text-[#869288]'
                            : meetsCat
                              ? 'text-[#1F6B3B]'
                              : 'text-[#B91C1C]'
                        }`}
                      >
                        {cat.totalAttempts > 0 ? `${cat.passRate}%` : '—'}
                      </span>
                      <span className="text-[11px] font-mono text-[#1D5B8C]">
                        Giỏi {cat.totalAttempts > 0 ? `${cat.gioiRate}%` : '—'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full bg-[#EDE4CE] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          meetsCat ? 'bg-[#1F6B3B]' : 'bg-[#B91C1C]'
                        }`}
                        style={{width: `${Math.min(100, Math.max(0, cat.passRate))}%`}}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-[#6B4E3D] truncate">
                    {cat.totalAttempts === 0
                      ? 'Chưa nhập điểm đợt này'
                      : cat.weakestExercise && cat.weakestExercise.passRate < 100
                        ? `Thấp nhất: ${cat.weakestExercise.name} (${cat.weakestExercise.passRate}%)`
                        : '100% quân số kiểm tra đạt'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main 2-Column Analytical Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Horizontal Proportional Comparison Chart by Company */}
        <div className="lg:col-span-7 bg-white border border-[#DDD0B1] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#3A1B12]">
                  So sánh kết quả theo Đại đội
                </h3>
                <p className="text-xs text-[#6B4E3D] mt-0.5">
                  Tỷ lệ đạt chuẩn và phân bố xếp loại của từng đại đội so với chỉ tiêu ≥{' '}
                  {data.settings.passRateTarget}%
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="inline-flex items-center p-0.5 bg-[#F4ECD8] border border-[#DDD0B1] rounded-md">
                  <button
                    type="button"
                    onClick={() => setCompanyChartMode('percent')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      companyChartMode === 'percent'
                        ? 'bg-white text-[#7C1D1B] shadow-xs'
                        : 'text-[#6B4E3D] hover:text-[#3A1B12]'
                    }`}
                  >
                    Tỷ lệ (%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompanyChartMode('count')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      companyChartMode === 'count'
                        ? 'bg-white text-[#7C1D1B] shadow-xs'
                        : 'text-[#6B4E3D] hover:text-[#3A1B12]'
                    }`}
                  >
                    Quân số
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="text-xs font-medium text-[#7C1D1B] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Phân tích sâu
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Clean Color Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[#EDE4CE] text-xs text-[#4A2F24]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#1F6B3B] shrink-0" />
                  Giỏi
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#1D5B8C] shrink-0" />
                  Khá
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#C6942D] shrink-0" />
                  Đạt
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#B91C1C] shrink-0" />
                  Chưa đạt
                </span>
              </div>
              {companyChartMode === 'percent' && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7C1D1B]">
                  <span className="w-3 border-t-2 border-dashed border-[#7C1D1B]" />
                  Chỉ tiêu đạt ≥ {data.settings.passRateTarget}%
                </span>
              )}
            </div>

            {metrics.companyChart.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#6B4E3D]">
                Chưa có dữ liệu Đại đội trong đơn vị.
              </div>
            ) : (
              <div className="space-y-4">
                {/* Top Scale Axis */}
                <div className="relative h-4 text-[10px] font-mono tabular-nums text-[#856A56] select-none">
                  {companyChartMode === 'percent' ? (
                    <>
                      <span className="absolute left-0">0%</span>
                      {Math.abs(data.settings.passRateTarget - 25) >= 8 && (
                        <span className="absolute left-1/4 -translate-x-1/2">25%</span>
                      )}
                      {Math.abs(data.settings.passRateTarget - 50) >= 8 && (
                        <span className="absolute left-1/2 -translate-x-1/2">50%</span>
                      )}
                      {Math.abs(data.settings.passRateTarget - 75) >= 8 && (
                        <span className="absolute left-3/4 -translate-x-1/2">75%</span>
                      )}
                      {Math.abs(data.settings.passRateTarget - 100) >= 8 && (
                        <span className="absolute right-0">100%</span>
                      )}
                      <span
                        className="absolute -top-0.5 -translate-x-1/2 font-semibold text-[#7C1D1B] bg-[#FBF6E8] px-1 rounded-xs"
                        style={{left: `${Math.min(96, Math.max(4, data.settings.passRateTarget))}%`}}
                      >
                        Mốc {data.settings.passRateTarget}%
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="absolute left-0">0</span>
                      <span className="absolute left-1/2 -translate-x-1/2">
                        {Math.round(metrics.maxCompanyTested / 2)} QN
                      </span>
                      <span className="absolute right-0">{metrics.maxCompanyTested} QN</span>
                    </>
                  )}
                </div>

                {/* Company Rows */}
                <div className="space-y-4">
                  {metrics.companyChart.map((comp) => {
                    const denom =
                      companyChartMode === 'percent'
                        ? Math.max(1, comp.tested)
                        : metrics.maxCompanyTested;
                    const segments = [
                      {key: 'gioi', label: 'Giỏi', count: comp.gioi, color: '#1F6B3B'},
                      {key: 'kha', label: 'Khá', count: comp.kha, color: '#1D5B8C'},
                      {key: 'dat', label: 'Đạt', count: comp.dat, color: '#C6942D'},
                      {key: 'khongDat', label: 'Chưa đạt', count: comp.khongDat, color: '#B91C1C'},
                    ].filter((seg) => seg.count > 0);

                    const isHovered = hoveredCompanyId === comp.id;

                    return (
                      <div
                        key={comp.id}
                        onMouseEnter={() => setHoveredCompanyId(comp.id)}
                        onMouseLeave={() => setHoveredCompanyId(null)}
                        className={`rounded-md p-2.5 -mx-2.5 transition-colors ${
                          isHovered ? 'bg-[#FBF6E8]' : ''
                        }`}
                      >
                        {/* Company Name & Key Metrics Header */}
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-1.5">
                          <div className="min-w-0 flex items-baseline gap-2">
                            <span className="text-sm font-bold text-[#3A1B12] truncate">
                              {comp.name}
                            </span>
                            <span className="text-xs text-[#6B4E3D] whitespace-nowrap font-mono tabular-nums">
                              {comp.tested}/{comp.total} đã chấm
                              {comp.mien > 0 ? ` · ${comp.mien} miễn` : ''}
                            </span>
                          </div>

                          <div className="flex items-baseline gap-3 text-xs whitespace-nowrap font-mono tabular-nums">
                            <span className="text-[#6B4E3D]">
                              Khá–Giỏi:{' '}
                              <strong className="text-[#1D5B8C]">
                                {comp.tested > 0 ? `${comp.goodRate.toFixed(1)}%` : '—'}
                              </strong>
                            </span>
                            <span className="text-[#6B4E3D]">·</span>
                            <span
                              className={`font-bold text-sm ${
                                comp.tested === 0
                                  ? 'text-[#856A56]'
                                  : comp.meetsTarget
                                    ? 'text-[#1F6B3B]'
                                    : 'text-[#B91C1C]'
                              }`}
                            >
                              {comp.tested > 0 ? `Đạt ${comp.passRate.toFixed(1)}%` : 'Chưa chấm'}
                            </span>
                            {comp.tested > 0 && (
                              <span
                                className={`font-sans text-[11px] font-medium ${
                                  comp.meetsTarget ? 'text-[#1F6B3B]' : 'text-[#B91C1C]'
                                }`}
                              >
                                {comp.meetsTarget ? 'Đạt chuẩn' : 'Dưới chuẩn'}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Horizontal Stacked Bar Track */}
                        <div className="relative h-8 w-full bg-[#EFE7D3] rounded-md overflow-hidden">
                          {/* Subtle 25/50/75 background gridlines */}
                          {companyChartMode === 'percent' && (
                            <>
                              <div className="pointer-events-none absolute inset-y-0 left-1/4 border-l border-[#DFD2B4]/80" />
                              <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-[#DFD2B4]/80" />
                              <div className="pointer-events-none absolute inset-y-0 left-3/4 border-l border-[#DFD2B4]/80" />
                            </>
                          )}

                          {comp.tested === 0 ? (
                            <div className="h-full flex items-center justify-center text-xs text-[#856A56]">
                              Chưa có kết quả kiểm tra trong đợt này
                            </div>
                          ) : (
                            <div className="h-full w-full flex">
                              {segments.map((seg, idx) => {
                                const widthPct = (seg.count / denom) * 100;
                                const sharePct = Math.round((seg.count / comp.tested) * 100);
                                return (
                                  <div
                                    key={seg.key}
                                    title={`${comp.name} — ${seg.label}: ${seg.count} quân nhân (${sharePct}%)`}
                                    className="h-full flex items-center justify-center overflow-hidden transition-opacity hover:opacity-90"
                                    style={{
                                      width: `${widthPct}%`,
                                      backgroundColor: seg.color,
                                      borderRight:
                                        idx < segments.length - 1
                                          ? '1px solid rgba(255,255,255,0.35)'
                                          : undefined,
                                    }}
                                  >
                                    {widthPct >= 18 ? (
                                      <span className="text-[11px] font-mono tabular-nums font-semibold text-white whitespace-nowrap px-1">
                                        {companyChartMode === 'percent'
                                          ? `${seg.count} (${sharePct}%)`
                                          : `${seg.count} QN`}
                                      </span>
                                    ) : widthPct >= 9 ? (
                                      <span className="text-[11px] font-mono tabular-nums font-semibold text-white whitespace-nowrap">
                                        {seg.count}
                                      </span>
                                    ) : null}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Target Pass-Rate Reference Line */}
                          {companyChartMode === 'percent' && (
                            <div
                              className="pointer-events-none absolute inset-y-0 border-l-2 border-dashed border-[#7C1D1B] z-10"
                              style={{
                                left: `${Math.min(99, Math.max(1, data.settings.passRateTarget))}%`,
                              }}
                            />
                          )}
                        </div>

                        {/* Compact Tabular Grade Breakdown Line */}
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B4E3D] font-mono tabular-nums">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                            <span>
                              Giỏi: <strong className="text-[#1F6B3B]">{comp.gioi}</strong>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Khá: <strong className="text-[#1D5B8C]">{comp.kha}</strong>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Đạt: <strong className="text-[#9A6700]">{comp.dat}</strong>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Chưa đạt:{' '}
                              <strong
                                className={
                                  comp.khongDat > 0 ? 'text-[#B91C1C]' : 'text-[#6B4E3D]'
                                }
                              >
                                {comp.khongDat}
                              </strong>
                            </span>
                          </div>
                          {comp.commanderName && (
                            <span className="font-sans text-[11px] text-[#856A56] truncate">
                              Chỉ huy: {comp.commanderName}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Schedule & Quick Actions */}
        <div className="lg:col-span-5 bg-white border border-[#DDD0B1] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-[#3A1B12]">
                Lịch kiểm tra hiện hành & sắp tới
              </h3>
              <button
                onClick={() => onNavigate('schedule')}
                className="text-xs font-medium text-[#7C1D1B] hover:underline whitespace-nowrap cursor-pointer"
              >
                Quản lý lịch
              </button>
            </div>

            {upcomingSessions.length === 0 ? (
              <p className="text-sm text-[#6B4E3D] py-8 text-center">
                Chưa có đợt kiểm tra nào được lên lịch sắp tới.
              </p>
            ) : (
              <div className="divide-y divide-[#EDE4CE]">
                {upcomingSessions.map((ses) => {
                  const pInfo = periodicOrdinals.get(ses.id);
                  const stdName = standardSetMap.get(ses.standardSetId);
                  return (
                    <div
                      key={ses.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#3A1B12] truncate">{ses.title}</p>
                        <p className="text-xs text-[#6B4E3D] mt-0.5">
                          <span className="font-mono tabular-nums">{formatDateVi(ses.date)}</span>
                          {pInfo ? ` · ${pInfo.fullLabel}` : ''}
                        </p>
                        {stdName && (
                          <p className="text-[11px] text-[#7C1D1B] mt-0.5 truncate">
                            Tiêu chuẩn: {stdName}
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                          ses.status === 'active' ? 'text-[#1F6B3B]' : 'text-[#9A6700]'
                        }`}
                      >
                        {ses.status === 'active' ? 'Đang kiểm tra' : 'Sắp diễn ra'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-[#EDE4CE] grid grid-cols-2 gap-3">
            {canEdit && (
              <button
                onClick={() => onNavigate('scoring')}
                className="flex items-center justify-center gap-2 py-2 px-3 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
              >
                <ClipboardEdit className="w-3.5 h-3.5" />
                Nhập điểm nhanh
              </button>
            )}
            <button
              onClick={() => onNavigate('health')}
              className="flex items-center justify-center gap-2 py-2 px-3 bg-white border border-[#DDD0B1] hover:bg-[#EDE2C6] text-[#3A1B12] text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
            >
              <HeartPulse className="w-3.5 h-3.5" />
              Sổ sức khỏe
            </button>
            {!canEdit && (
              <button
                onClick={() => onNavigate('schedule')}
                className="flex items-center justify-center gap-2 py-2 px-3 bg-white border border-[#DDD0B1] hover:bg-[#EDE2C6] text-[#3A1B12] text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                Xem lịch thi
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Company Line Chart across All Exercises */}
      <div className="bg-white border border-[#DDD0B1] rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-4 border-b border-[#EDE4CE]">
          <div>
            <h3 className="font-display text-base font-bold text-[#3A1B12]">
              Biểu đồ đường so sánh các Đại đội theo từng nội dung kiểm tra
            </h3>
            <p className="text-xs text-[#6B4E3D] mt-0.5">
              Theo dõi mức chênh lệch giữa từng đại đội và trung bình toàn đơn vị qua{' '}
              {filteredExerciseLines.length} nội dung kiểm tra (di chuột vào từng điểm để xem thành tích trung bình thực tế)
            </p>
          </div>
          <div className="inline-flex items-center p-0.5 bg-[#F4ECD8] border border-[#DDD0B1] rounded-md self-start shrink-0">
            <button
              type="button"
              onClick={() => setExerciseLineMetric('passRate')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                exerciseLineMetric === 'passRate'
                  ? 'bg-white text-[#7C1D1B] shadow-xs'
                  : 'text-[#6B4E3D] hover:text-[#3A1B12]'
              }`}
            >
              Tỷ lệ Đạt (%)
            </button>
            <button
              type="button"
              onClick={() => setExerciseLineMetric('goodRate')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                exerciseLineMetric === 'goodRate'
                  ? 'bg-white text-[#7C1D1B] shadow-xs'
                  : 'text-[#6B4E3D] hover:text-[#3A1B12]'
              }`}
            >
              Tỷ lệ Khá – Giỏi (%)
            </button>
          </div>
        </div>

        {/* Category Filter Bar */}
        {metrics.categoryCards.length > 1 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setExerciseLineCategory('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                exerciseLineCategory === 'all'
                  ? 'bg-[#7C1D1B] text-white'
                  : 'bg-[#F4ECD8] text-[#4A2F24] hover:bg-[#EAE0C5]'
              }`}
            >
              Tất cả ({metrics.exerciseCompanyLines.length} môn)
            </button>
            {metrics.categoryCards.map((cat) => (
              <button
                key={cat.category}
                type="button"
                onClick={() => setExerciseLineCategory(cat.category)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  exerciseLineCategory === cat.category
                    ? 'bg-[#7C1D1B] text-white'
                    : 'bg-[#F4ECD8] text-[#4A2F24] hover:bg-[#EAE0C5]'
                }`}
              >
                {cat.category} ({cat.exerciseCount})
              </button>
            ))}
          </div>
        )}

        {metrics.testedCount === 0 || companies.length === 0 || filteredExerciseLines.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#6B4E3D]">
            Chưa có dữ liệu điểm trong đợt kiểm tra này để vẽ biểu đồ so sánh theo từng nội dung.
          </div>
        ) : (
          <div className="mt-4 h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={filteredExerciseLines}
                margin={{
                  top: 14,
                  right: 24,
                  left: 0,
                  bottom: filteredExerciseLines.length > 6 ? 26 : 6,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7DCC0" vertical={false} />
                <XAxis
                  dataKey="exerciseName"
                  interval={0}
                  angle={filteredExerciseLines.length > 6 ? -18 : 0}
                  textAnchor={filteredExerciseLines.length > 6 ? 'end' : 'middle'}
                  height={filteredExerciseLines.length > 6 ? 62 : 32}
                  tick={{fontSize: 11.5, fill: '#4A2F24'}}
                  axisLine={{stroke: '#DDD0B1'}}
                  tickLine={{stroke: '#DDD0B1'}}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 20, 40, 60, 80, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{fontSize: 11.5, fill: '#6B4E3D'}}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip
                  content={({active, payload}) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0]?.payload as ExerciseCompanyLinePoint | undefined;
                    if (!row) return null;
                    const metricLabel =
                      exerciseLineMetric === 'passRate' ? 'Tỷ lệ Đạt' : 'Tỷ lệ Khá–Giỏi';
                    const unitVal =
                      exerciseLineMetric === 'passRate' ? row.unitPassRate : row.unitGoodRate;

                    return (
                      <div className="bg-white border border-[#DDD0B1] rounded-lg shadow-md p-3 text-xs min-w-[280px]">
                        <div className="pb-2 mb-2 border-b border-[#EDE4CE]">
                          <p className="font-display font-bold text-[#3A1B12] text-sm">
                            {row.exerciseName}
                          </p>
                          <p className="text-[11px] text-[#6B4E3D] mt-0.5">
                            {row.category} · {metricLabel}
                          </p>
                        </div>
                        <div className="space-y-1.5">
                          {companies.map((comp, idx) => {
                            const cell = row.companyMeta[comp.id];
                            const rate =
                              exerciseLineMetric === 'passRate' ? cell?.passRate : cell?.goodRate;
                            const countNum =
                              exerciseLineMetric === 'passRate' ? cell?.passed : cell?.good;
                            const color = COMPANY_LINE_COLORS[idx % COMPANY_LINE_COLORS.length];
                            return (
                              <div
                                key={comp.id}
                                className="flex items-center justify-between gap-4"
                              >
                                <span className="flex items-center gap-2 text-[#3A1B12] font-medium truncate">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{backgroundColor: color}}
                                  />
                                  <span className="truncate">{comp.name}</span>
                                </span>
                                <span className="font-mono tabular-nums text-right whitespace-nowrap text-[#4A2F24]">
                                  {rate !== null && rate !== undefined ? (
                                    <>
                                      <strong className="text-[#3A1B12]">{rate.toFixed(1)}%</strong>
                                      <span className="text-[#856A56]">
                                        {' '}
                                        ({countNum}/{cell.tested} · TB: {cell.avgDisplay})
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-[#856A56]">Chưa chấm</span>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                          <div className="pt-1.5 mt-1.5 border-t border-[#EDE4CE] flex items-center justify-between gap-4 text-[#6B4E3D]">
                            <span className="flex items-center gap-2 font-medium">
                              <span className="w-2.5 border-t-2 border-dashed border-[#6B4E3D] shrink-0" />
                              TB toàn đơn vị
                            </span>
                            <span className="font-mono tabular-nums whitespace-nowrap">
                              <strong className="text-[#3A1B12]">
                                {unitVal !== null ? `${unitVal.toFixed(1)}%` : '—'}
                              </strong>
                              <span className="text-[#856A56]"> · TB: {row.unitAvgDisplay}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend
                  verticalAlign="top"
                  height={32}
                  wrapperStyle={{fontSize: '12px', paddingBottom: '8px'}}
                />
                {exerciseLineMetric === 'passRate' && (
                  <ReferenceLine
                    y={data.settings.passRateTarget}
                    stroke="#7C1D1B"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: `Chỉ tiêu ${data.settings.passRateTarget}%`,
                      position: 'insideTopRight',
                      fill: '#7C1D1B',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  />
                )}
                {companies.map((comp, idx) => {
                  const color = COMPANY_LINE_COLORS[idx % COMPANY_LINE_COLORS.length];
                  return (
                    <Line
                      key={comp.id}
                      type="monotone"
                      dataKey={
                        exerciseLineMetric === 'passRate' ? `pass_${comp.id}` : `good_${comp.id}`
                      }
                      name={comp.name}
                      stroke={color}
                      strokeWidth={2.5}
                      dot={{r: 4, strokeWidth: 2, fill: '#FFFFFF', stroke: color}}
                      activeDot={{r: 6, strokeWidth: 2, fill: color, stroke: '#FFFFFF'}}
                      connectNulls
                      isAnimationActive={false}
                    />
                  );
                })}
                <Line
                  type="monotone"
                  dataKey={exerciseLineMetric === 'passRate' ? 'unitPassRate' : 'unitGoodRate'}
                  name="TB toàn đơn vị"
                  stroke="#6B4E3D"
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                  dot={{r: 2.5, fill: '#6B4E3D', strokeWidth: 0}}
                  activeDot={{r: 4.5, fill: '#6B4E3D'}}
                  connectNulls
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Attention Table: Failed Exercises, Medical Exemptions, or Declining Performance */}
      <div className="bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DDD0B1] flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#3A1B12]">
              Quân nhân cần chú ý (Chưa đạt, Miễn giảm hoặc Giảm phong độ)
            </h3>
            <p className="text-xs text-[#6B4E3D]">
              Bấm vào từng quân nhân để mở chi tiết biểu đồ 12 nội dung và biện pháp huấn luyện đề xuất
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#6B4E3D]">
            {metrics.attentionList.length} trường hợp
          </span>
        </div>

        {metrics.attentionList.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B4E3D]">
            Toàn đơn vị hiện không có quân nhân chưa đạt, tạm miễn hoặc giảm phong độ trong đợt này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-xs font-semibold text-[#6B4E3D]">
                  <th className="py-2.5 px-4">Mã QN</th>
                  <th className="py-2.5 px-4">Họ và tên</th>
                  <th className="py-2.5 px-4">Đơn vị</th>
                  <th className="py-2.5 px-4">Sức khỏe</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Xếp loại đợt này</th>
                  <th className="py-2.5 px-4">Nội dung cần lưu ý & Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE4CE] text-sm">
                {metrics.attentionList.map(
                  ({soldier, grade, failedExercises, decliningCount, isDecliningOverall}) => {
                    const exemptNames = soldier.exemptExerciseIds
                      .map((id) => exerciseMap.get(id)?.name)
                      .filter(Boolean);

                    return (
                      <tr
                        key={soldier.id}
                        onClick={() => onSelectSoldier(soldier)}
                        className="hover:bg-[#F4ECD8] cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-[#6B4E3D] whitespace-nowrap">
                          {soldier.code}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className="font-medium text-[#3A1B12]">{soldier.fullName}</span>
                          <span className="text-xs text-[#6B4E3D] ml-2">· {soldier.rank}</span>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#6B4E3D] whitespace-nowrap">
                          {unitMap.get(soldier.companyId) || '—'}
                          {soldier.platoonId ? ` / ${unitMap.get(soldier.platoonId)}` : ''}
                        </td>
                        <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              soldier.healthCategory === 'tam_mien'
                                ? 'text-[#B91C1C] font-medium'
                                : soldier.healthCategory === 'loai_1'
                                  ? 'text-[#1F6B3B]'
                                  : 'text-[#9A6700] font-medium'
                            }
                          >
                            {HEALTH_CATEGORY_LABELS[soldier.healthCategory]}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap">
                          <span
                            className={
                              grade === 'khong_dat'
                                ? 'text-[#B91C1C]'
                                : grade === 'mien'
                                  ? 'text-[#9A6700]'
                                  : grade === 'gioi'
                                    ? 'text-[#1F6B3B]'
                                    : grade === 'kha'
                                      ? 'text-[#1D5B8C]'
                                      : 'text-[#9A6700]'
                            }
                          >
                            {GRADE_LABELS[grade]}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#4A2F24] max-w-md">
                          {failedExercises.length > 0 ? (
                            <span className="text-[#B91C1C]">
                              Chưa đạt {failedExercises.length} môn:{' '}
                              {failedExercises
                                .slice(0, 3)
                                .map((f) => `${f.name} (${f.display})`)
                                .join(', ')}
                              {failedExercises.length > 3
                                ? ` +${failedExercises.length - 3} môn khác`
                                : ''}
                            </span>
                          ) : soldier.healthCategory === 'tam_mien' ? (
                            <span>
                              Tạm miễn toàn bộ nội dung
                              {soldier.healthNote ? ` · ${soldier.healthNote}` : ''}
                            </span>
                          ) : exemptNames.length > 0 ? (
                            <span>
                              Miễn {exemptNames.join(', ')}
                              {soldier.healthNote ? ` · ${soldier.healthNote}` : ''}
                            </span>
                          ) : isDecliningOverall ? (
                            <span className="inline-flex items-center gap-1 text-[#B91C1C]">
                              <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                              Giảm thành tích ở {decliningCount} môn qua các đợt gần đây
                            </span>
                          ) : (
                            <span>{soldier.healthNote || 'Cần theo dõi rèn luyện bổ trợ'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
