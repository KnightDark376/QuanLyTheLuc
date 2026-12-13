import React, {useMemo} from 'react';
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {Compass, TrendingDown, TrendingUp} from 'lucide-react';
import {
  GRADE_LABELS,
  findStandard,
  formatMeasurementValue,
} from '../shared/scoring.ts';
import type {
  BootstrapSnapshot,
  Exercise,
  FitnessStandard,
  GradeLevel,
  Soldier,
  TestResult,
} from '../shared/types.ts';
import type {ExerciseProgression} from '../shared/scoring.ts';

interface SoldierRadarCardProps {
  soldier: Soldier;
  data: BootstrapSnapshot;
  standardSetId: string;
  exerciseProgressions: ExerciseProgression[];
}

function normalizeResultScore(
  result: TestResult,
  exercise: Exercise,
  standard: FitnessStandard | undefined
): number {
  if (exercise.direction === 'pass_fail' || exercise.unit === 'dat_khong_dat') {
    return result.grade === 'khong_dat' ? 35 : 80;
  }

  const val = result.rawValue;
  if (val === null || Number.isNaN(val) || !standard) {
    const fallback: Record<GradeLevel, number> = {
      gioi: 95,
      kha: 82,
      dat: 66,
      khong_dat: 35,
      mien: 0,
      chua_nhap: 0,
    };
    return fallback[result.grade] ?? 50;
  }

  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
  const {gioiThreshold: g, khaThreshold: k, datThreshold: d} = standard;

  if (exercise.direction === 'lower_better') {
    const gk = Math.max(0.01, k - g);
    const dk = Math.max(0.01, d - k);
    if (val <= g) {
      return Math.round(90 + clamp((g - val) / gk, 0, 1) * 10);
    }
    if (val <= k) {
      return Math.round(80 + ((k - val) / gk) * 10);
    }
    if (val <= d) {
      return Math.round(60 + ((d - val) / dk) * 20);
    }
    return Math.round(clamp(58 - ((val - d) / dk) * 28, 15, 58));
  } else {
    const gk = Math.max(0.01, g - k);
    const dk = Math.max(0.01, k - d);
    if (val >= g) {
      return Math.round(90 + clamp((val - g) / gk, 0, 1) * 10);
    }
    if (val >= k) {
      return Math.round(80 + ((val - k) / gk) * 10);
    }
    if (val >= d) {
      return Math.round(60 + ((val - d) / dk) * 20);
    }
    return Math.round(clamp(58 - ((d - val) / dk) * 28, 15, 58));
  }
}

interface RadarAxisPoint {
  category: string;
  latestScore: number;
  prevScore: number | null;
  targetLine: number;
  latestDetails: string[];
  prevDetails: string[];
}

export const SoldierRadarCard: React.FC<SoldierRadarCardProps> = ({
  soldier,
  data,
  standardSetId,
  exerciseProgressions,
}) => {
  const radarData = useMemo(() => {
    const chronological = [...data.sessions].sort((a, b) => a.date.localeCompare(b.date));
    const soldierRes = data.results.filter(
      (r) => r.soldierId === soldier.id && !r.isExempt && r.rawValue !== null
    );
    const sessionsWithScores = chronological.filter((ses) =>
      soldierRes.some((r) => r.sessionId === ses.id)
    );

    if (sessionsWithScores.length === 0) {
      return {points: [] as RadarAxisPoint[], latestSession: null, prevSession: null};
    }

    const latestSession = sessionsWithScores[sessionsWithScores.length - 1];
    const prevSession =
      sessionsWithScores.length >= 2 ? sessionsWithScores[sessionsWithScores.length - 2] : null;

    const categories: string[] = [];
    const byCategory = new Map<string, Exercise[]>();
    for (const ex of data.exercises) {
      const cat = ex.category || 'Nội dung khác';
      if (!byCategory.has(cat)) {
        categories.push(cat);
        byCategory.set(cat, []);
      }
      byCategory.get(cat)!.push(ex);
    }

    const resMap = new Map(soldierRes.map((r) => [`${r.sessionId}::${r.exerciseId}`, r]));

    const points: RadarAxisPoint[] = [];
    for (const category of categories) {
      const exList = byCategory.get(category) || [];
      const latestScores: number[] = [];
      const latestDetails: string[] = [];
      const prevScores: number[] = [];
      const prevDetails: string[] = [];

      for (const ex of exList) {
        const std = findStandard(
          data.standards,
          ex.id,
          standardSetId || latestSession.standardSetId
        );
        const lr = resMap.get(`${latestSession.id}::${ex.id}`);
        if (lr) {
          const sc = normalizeResultScore(lr, ex, std);
          latestScores.push(sc);
          latestDetails.push(
            `${ex.name}: ${lr.displayValue || formatMeasurementValue(lr.rawValue, ex.unit)} (${GRADE_LABELS[lr.grade]})`
          );
        }
        if (prevSession) {
          const pr = resMap.get(`${prevSession.id}::${ex.id}`);
          if (pr) {
            const pStd = findStandard(
              data.standards,
              ex.id,
              standardSetId || prevSession.standardSetId
            );
            const psc = normalizeResultScore(pr, ex, pStd);
            prevScores.push(psc);
            prevDetails.push(
              `${ex.name}: ${pr.displayValue || formatMeasurementValue(pr.rawValue, ex.unit)} (${GRADE_LABELS[pr.grade]})`
            );
          }
        }
      }

      if (latestScores.length === 0 && prevScores.length === 0) continue;

      const avg = (arr: number[]) =>
        arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

      points.push({
        category,
        latestScore: avg(latestScores),
        prevScore: prevScores.length > 0 ? avg(prevScores) : null,
        targetLine: 60,
        latestDetails,
        prevDetails,
      });
    }

    return {points, latestSession, prevSession};
  }, [data.exercises, data.results, data.sessions, data.standards, soldier.id, standardSetId]);

  if (radarData.points.length < 3) {
    return null;
  }

  const hasPrev = Boolean(radarData.prevSession && radarData.points.some((p) => p.prevScore !== null));
  const deltas = exerciseProgressions.filter((p) => p.points.length >= 2);

  return (
    <div className="bg-[#FFFDF8] border border-[#DDD0B1] rounded-lg p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#EDE4CE]">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#7C1D1B] shrink-0" />
            <h4 className="font-display text-sm font-bold text-[#3A1B12] uppercase tracking-wide">
              Biểu đồ Radar cân bằng thể lực & Chênh lệch tiến bộ
            </h4>
          </div>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Quy đổi thang điểm 0–100 theo bộ tiêu chuẩn hiện chọn (Mốc Đạt = 60, Khá = 80, Giỏi ≥ 90) qua {radarData.points.length} nhóm thể lực.
          </p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-[#6B4E3D] shrink-0">
          {radarData.latestSession?.title}
          {radarData.prevSession ? ` vs ${radarData.prevSession.title}` : ''}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Radar Chart */}
        <div className="lg:col-span-7 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarData.points}>
              <PolarGrid stroke="var(--chart-polar-grid)" />
              <PolarAngleAxis
                dataKey="category"
                tick={{fontSize: 11.5, fill: 'var(--chart-axis-text)', fontWeight: 600}}
              />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 100]}
                ticks={[0, 40, 60, 80, 100]}
                tick={{fontSize: 10, fill: 'var(--chart-axis-muted)'}}
              />
              <Radar
                name="Ngưỡng Đạt (60)"
                dataKey="targetLine"
                stroke="var(--chart-dat)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
                isAnimationActive={false}
              />
              {hasPrev && (
                <Radar
                  name={`Đợt trước (${radarData.prevSession?.title || ''})`}
                  dataKey="prevScore"
                  stroke="var(--chart-kha)"
                  strokeWidth={2}
                  fill="var(--chart-kha)"
                  fillOpacity={0.18}
                  isAnimationActive={false}
                />
              )}
              <Radar
                name={`Đợt gần nhất (${radarData.latestSession?.title || ''})`}
                dataKey="latestScore"
                stroke="var(--chart-crimson)"
                strokeWidth={2.5}
                fill="var(--chart-crimson)"
                fillOpacity={0.26}
                isAnimationActive={false}
              />
              <Legend wrapperStyle={{fontSize: '11.5px'}} />
              <Tooltip
                content={({active, payload}) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const pt = payload[0]?.payload as RadarAxisPoint | undefined;
                  if (!pt) return null;
                  return (
                    <div className="bg-white border border-[#DDD0B1] rounded-lg shadow-md p-3 text-xs max-w-xs space-y-1.5">
                      <p className="font-display font-bold text-[#3A1B12]">{pt.category}</p>
                      <div className="font-mono tabular-nums text-[#7C1D1B] font-semibold">
                        Đợt gần nhất: {pt.latestScore}/100
                        {pt.prevScore !== null && (
                          <span className="text-[#1D5B8C] ml-2">
                            (Đợt trước: {pt.prevScore}/100)
                          </span>
                        )}
                      </div>
                      {pt.latestDetails.length > 0 && (
                        <ul className="pt-1 border-t border-[#EDE4CE] space-y-0.5 text-[11px] text-[#4A2F24]">
                          {pt.latestDetails.map((d, idx) => (
                            <li key={idx}>• {d}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        {/* Concrete Delta List per Exercise */}
        <div className="lg:col-span-5 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[#6B4E3D]">
            Biến động từng môn so với đợt trước
          </p>
          {deltas.length === 0 ? (
            <div className="bg-white border border-[#EDE4CE] rounded p-3 text-xs text-[#6B4E3D]">
              Cần tối thiểu 2 đợt kiểm tra để hiển thị mức chênh lệch tiến bộ / thụt lùi từng môn.
            </div>
          ) : (
            <div className="divide-y divide-[#EDE4CE] bg-white border border-[#EDE4CE] rounded max-h-64 overflow-y-auto">
              {deltas.map((prog) => {
                const isUp = prog.trend === 'improved';
                const isDown = prog.trend === 'declined';
                return (
                  <div
                    key={prog.exercise.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#3A1B12] truncate">
                        {prog.exercise.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#6B4E3D]">
                        Hiện tại: <strong className="text-[#3A1B12]">{prog.latestDisplay}</strong> (
                        {GRADE_LABELS[prog.latestGrade]})
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-medium whitespace-nowrap shrink-0 text-[11px] ${
                        isUp
                          ? 'text-[#1F6B3B]'
                          : isDown
                            ? 'text-[#B91C1C]'
                            : 'text-[#6B4E3D]'
                      }`}
                    >
                      {isUp && <TrendingUp className="w-3.5 h-3.5" />}
                      {isDown && <TrendingDown className="w-3.5 h-3.5" />}
                      {prog.deltaLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
