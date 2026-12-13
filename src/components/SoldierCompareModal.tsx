import React, {useMemo, useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {Award, GitCompareArrows, Plus, X} from 'lucide-react';
import {
  GRADE_LABELS,
  GRADE_POINTS,
  HEALTH_CATEGORY_LABELS,
  computeUniformYAxis,
  evaluateOverallSoldierGrade,
  formatAxisTickValue,
  formatBirthDate,
  formatMeasurementValue,
} from '../shared/scoring.ts';
import type {BootstrapSnapshot, Exercise, GradeLevel, Soldier} from '../shared/types.ts';

interface SoldierCompareModalProps {
  data: BootstrapSnapshot;
  initialSoldierIds: string[];
  onClose: () => void;
}

const COMPARE_COLORS = [
  'var(--chart-compare-1)',
  'var(--chart-compare-2)',
  'var(--chart-compare-3)',
  'var(--chart-compare-4)',
];

const GRADE_TEXT_COLORS: Record<GradeLevel, string> = {
  gioi: 'text-[#1F6B3B] font-semibold',
  kha: 'text-[#1D5B8C] font-semibold',
  dat: 'text-[#9A6700] font-medium',
  khong_dat: 'text-[#B91C1C] font-semibold',
  mien: 'text-[#6B4E3D] font-medium',
  chua_nhap: 'text-[#869288]',
};

export const SoldierCompareModal: React.FC<SoldierCompareModalProps> = ({
  data,
  initialSoldierIds,
  onClose,
}) => {
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);
  const soldierMap = useMemo(() => new Map(data.soldiers.map((s) => [s.id, s])), [data.soldiers]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const valid = initialSoldierIds.filter((id) => data.soldiers.some((s) => s.id === id)).slice(0, 4);
    if (valid.length >= 2) return valid;
    const next = [...valid];
    for (const s of data.soldiers) {
      if (next.length >= 2) break;
      if (!next.includes(s.id)) next.push(s.id);
    }
    return next;
  });

  const [addCandidateId, setAddCandidateId] = useState<string>('');
  const [sessionId, setSessionId] = useState<string>(
    () => data.sessions.find((s) => s.status === 'active' || s.status === 'completed')?.id || data.sessions[0]?.id || ''
  );

  const selectedSoldiers: Soldier[] = useMemo(
    () => selectedIds.map((id) => soldierMap.get(id)).filter((s): s is Soldier => Boolean(s)),
    [selectedIds, soldierMap]
  );

  const availableToAdd = useMemo(
    () => data.soldiers.filter((s) => !selectedIds.includes(s.id)),
    [data.soldiers, selectedIds]
  );

  const sessionResults = useMemo(
    () => data.results.filter((r) => r.sessionId === sessionId),
    [data.results, sessionId]
  );

  // Exercises that at least one selected soldier has a result for (or mandatory exercises if none)
  const comparedExercises: Exercise[] = useMemo(() => {
    const testedExIds = new Set(
      sessionResults
        .filter((r) => selectedIds.includes(r.soldierId) && !r.isExempt && r.rawValue !== null)
        .map((r) => r.exerciseId)
    );
    const list = data.exercises.filter((ex) => testedExIds.has(ex.id));
    if (list.length > 0) return list;
    return data.exercises.filter((ex) => ex.isMandatory);
  }, [data.exercises, sessionResults, selectedIds]);

  const [focusedExerciseId, setFocusedExerciseId] = useState<string>('');
  const activeFocusedExercise = useMemo(() => {
    return (
      comparedExercises.find((e) => e.id === focusedExerciseId) ||
      comparedExercises[0] ||
      null
    );
  }, [comparedExercises, focusedExerciseId]);

  const soldierEvaluations = useMemo(() => {
    return selectedSoldiers.map((soldier, idx) => {
      const sResults = sessionResults.filter((r) => r.soldierId === soldier.id);
      const byEx = new Map(sResults.map((r) => [r.exerciseId, r]));
      const overall = evaluateOverallSoldierGrade(soldier, sResults, data.exercises);
      return {
        soldier,
        color: COMPARE_COLORS[idx % COMPARE_COLORS.length],
        byEx,
        overall,
      };
    });
  }, [selectedSoldiers, sessionResults, data.exercises]);

  // Determine best soldier ID(s) for each exercise
  const bestByExercise = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const ex of comparedExercises) {
      const entries = soldierEvaluations
        .map((ev) => {
          const r = ev.byEx.get(ex.id);
          if (!r || r.isExempt || r.rawValue === null) return null;
          return {soldierId: ev.soldier.id, val: r.rawValue};
        })
        .filter((x): x is {soldierId: string; val: number} => x !== null);

      if (entries.length < 2) continue;
      const bestVal =
        ex.direction === 'lower_better'
          ? Math.min(...entries.map((e) => e.val))
          : Math.max(...entries.map((e) => e.val));
      const winners = new Set(entries.filter((e) => Math.abs(e.val - bestVal) < 0.001).map((e) => e.soldierId));
      if (winners.size < entries.length) {
        map.set(ex.id, winners);
      }
    }
    return map;
  }, [comparedExercises, soldierEvaluations]);

  // Data for grouped BarChart of normalized grade points (0-3) across all exercises
  const gradeChartData = useMemo(() => {
    return comparedExercises.map((ex) => {
      const row: Record<string, string | number> = {
        exercise: ex.name,
      };
      for (const ev of soldierEvaluations) {
        const r = ev.byEx.get(ex.id);
        row[ev.soldier.id] = r && !r.isExempt ? GRADE_POINTS[r.grade] : 0;
      }
      return row;
    });
  }, [comparedExercises, soldierEvaluations]);

  // Data for single focused exercise raw measurement comparison
  const focusedExerciseChartData = useMemo(() => {
    if (!activeFocusedExercise) return [];
    return soldierEvaluations.map((ev) => {
      const r = ev.byEx.get(activeFocusedExercise.id);
      const hasValue = Boolean(r && !r.isExempt && r.rawValue !== null);
      return {
        name: ev.soldier.fullName,
        value: hasValue && r && r.rawValue !== null ? r.rawValue : 0,
        hasValue,
        display: r ? (r.isExempt ? 'Miễn' : r.displayValue || '—') : 'Chưa nhập',
        grade: r ? GRADE_LABELS[r.grade] : 'Chưa nhập',
        fill: ev.color,
      };
    });
  }, [activeFocusedExercise, soldierEvaluations]);

  const focusedYAxis = useMemo(() => {
    if (!activeFocusedExercise) {
      return {domain: [0, 4] as [number, number], ticks: [0, 1, 2, 3, 4], step: 1};
    }
    const vals = focusedExerciseChartData.filter((d) => d.hasValue).map((d) => d.value);
    return computeUniformYAxis(vals, activeFocusedExercise.unit, {
      startAtZero: true,
      maxIntervals: 5,
    });
  }, [activeFocusedExercise, focusedExerciseChartData]);

  // Auto-generated comparison insights
  const comparisonSummary = useMemo(() => {
    if (soldierEvaluations.length < 2) {
      return 'Chọn tối thiểu 2 quân nhân để xem bảng phân tích đối chiếu.';
    }
    const scored = soldierEvaluations.filter((ev) => ev.overall.completedCount > 0);
    if (scored.length === 0) {
      return 'Các quân nhân đang chọn chưa có dữ liệu điểm trong đợt kiểm tra này.';
    }
    const sorted = [...scored].sort((a, b) => b.overall.avgScore - a.overall.avgScore);
    const leader = sorted[0];
    const runnerUp = sorted[1];

    const winCounts = new Map<string, number>();
    for (const winners of bestByExercise.values()) {
      for (const sid of winners) {
        winCounts.set(sid, (winCounts.get(sid) || 0) + 1);
      }
    }

    const leaderWins = winCounts.get(leader.soldier.id) || 0;
    if (runnerUp && Math.abs(leader.overall.avgScore - runnerUp.overall.avgScore) < 0.01) {
      return `${leader.soldier.rank} ${leader.soldier.fullName} và ${runnerUp.soldier.rank} ${runnerUp.soldier.fullName} có điểm quy đổi ngang nhau (${leader.overall.avgScore.toFixed(2)} điểm — ${GRADE_LABELS[leader.overall.grade]}). Xem chi tiết từng môn bên dưới để đối chiếu thế mạnh riêng.`;
    }
    return `${leader.soldier.rank} ${leader.soldier.fullName} đang dẫn đầu nhóm so sánh với xếp loại ${GRADE_LABELS[leader.overall.grade]} (điểm TB quy đổi ${leader.overall.avgScore.toFixed(2)}/3,00${
      leaderWins > 0 ? `, dẫn đầu ${leaderWins}/${comparedExercises.length} nội dung` : ''
    }).`;
  }, [soldierEvaluations, bestByExercise, comparedExercises.length]);

  const handleAddSoldier = () => {
    if (!addCandidateId || selectedIds.length >= 4 || selectedIds.includes(addCandidateId)) return;
    setSelectedIds([...selectedIds, addCandidateId]);
    setAddCandidateId('');
  };

  const handleRemoveSoldier = (id: string) => {
    if (selectedIds.length <= 2) return;
    setSelectedIds(selectedIds.filter((x) => x !== id));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-[#FFFDF8] border border-[#DDD0B1] rounded-lg w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#7C1D1B] text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GitCompareArrows className="w-5 h-5 text-[#F5D67B] shrink-0" />
            <div>
              <h3 className="font-display text-base font-bold">So sánh thể lực quân nhân</h3>
              <p className="text-xs text-[#F4ECD8]/80">
                Đối chiếu trực tiếp thành tích từng nội dung và điểm quy đổi giữa 2–4 quân nhân
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {data.sessions.length > 0 && (
              <select
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[#5B1312] text-white border border-white/25 rounded focus:outline-none focus:border-[#F5D67B]"
              >
                {data.sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.date})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#F4ECD8]/80 hover:text-white hover:bg-white/10 rounded cursor-pointer"
              aria-label="Đóng so sánh"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Soldier Selector Strip */}
          <div className="bg-white border border-[#DDD0B1] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#3A1B12]">
                Quân nhân đang so sánh ({selectedSoldiers.length}/4)
              </span>
              {selectedSoldiers.length < 4 && availableToAdd.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    value={addCandidateId}
                    onChange={(e) => setAddCandidateId(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white border border-[#DDD0B1] rounded max-w-xs"
                  >
                    <option value="">+ Chọn thêm quân nhân để so sánh...</option>
                    {availableToAdd.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.rank} {s.fullName} ({unitMap.get(s.companyId)})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddSoldier}
                    disabled={!addCandidateId}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#7C1D1B] hover:bg-[#5E1312] disabled:opacity-45 text-white text-xs font-medium rounded cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {soldierEvaluations.map((ev) => (
                <div
                  key={ev.soldier.id}
                  className="p-3 rounded border border-[#DDD0B1] bg-[#FBF6E8] flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{backgroundColor: ev.color}}
                      />
                      <span className="text-sm font-semibold text-[#3A1B12] truncate">
                        {ev.soldier.fullName}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6B4E3D] mt-0.5 truncate">
                      {ev.soldier.rank} · {unitMap.get(ev.soldier.companyId)}
                    </p>
                    <p className={`text-xs mt-1 ${GRADE_TEXT_COLORS[ev.overall.grade]}`}>
                      {GRADE_LABELS[ev.overall.grade]}
                      {ev.overall.completedCount > 0
                        ? ` (${ev.overall.avgScore.toFixed(2)} đ)`
                        : ''}
                    </p>
                  </div>
                  {selectedSoldiers.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSoldier(ev.soldier.id)}
                      className="p-1 text-[#6B4E3D] hover:text-[#B91C1C] cursor-pointer shrink-0"
                      title="Bỏ khỏi danh sách so sánh"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Automated Comparison Insight */}
          <div className="p-4 bg-[#F4ECD8] border border-[#C9B37E] rounded-lg flex items-start gap-3">
            <Award className="w-5 h-5 text-[#7C1D1B] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-[#7C1D1B] uppercase tracking-wide">
                Nhận xét đối chiếu
              </p>
              <p className="text-sm text-[#3A1B12] mt-0.5 leading-relaxed">{comparisonSummary}</p>
            </div>
          </div>

          {/* Side-by-side Table */}
          <div className="bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EDE4CE] bg-[#F4ECD8]">
              <h4 className="font-display text-sm font-bold text-[#3A1B12]">
                Bảng đối chiếu kết quả từng nội dung kiểm tra
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#FFFDF8] border-b border-[#DDD0B1] text-xs font-semibold text-[#6B4E3D]">
                    <th className="py-2.5 px-4 min-w-[180px]">Chỉ tiêu / Nội dung</th>
                    {soldierEvaluations.map((ev) => (
                      <th key={ev.soldier.id} className="py-2.5 px-4 text-center min-w-[150px]">
                        <div className="inline-flex items-center gap-1.5 text-[#3A1B12]">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{backgroundColor: ev.color}}
                          />
                          <span>{ev.soldier.fullName}</span>
                        </div>
                        <div className="text-[11px] font-normal text-[#6B4E3D]">{ev.soldier.code}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE4CE] text-xs">
                  <tr>
                    <td className="py-2 px-4 font-medium text-[#6B4E3D]">Đơn vị</td>
                    {soldierEvaluations.map((ev) => (
                      <td key={ev.soldier.id} className="py-2 px-4 text-center text-[#3A1B12]">
                        {unitMap.get(ev.soldier.companyId) || '—'}
                        {ev.soldier.platoonId ? ` / ${unitMap.get(ev.soldier.platoonId)}` : ''}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-4 font-medium text-[#6B4E3D]">Ngày sinh</td>
                    {soldierEvaluations.map((ev) => (
                      <td key={ev.soldier.id} className="py-2 px-4 text-center font-mono tabular-nums text-[#3A1B12]">
                        {formatBirthDate(ev.soldier.birthDate, ev.soldier.birthYear)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 px-4 font-medium text-[#6B4E3D]">Sức khỏe</td>
                    {soldierEvaluations.map((ev) => (
                      <td key={ev.soldier.id} className="py-2 px-4 text-center text-[#3A1B12]">
                        {HEALTH_CATEGORY_LABELS[ev.soldier.healthCategory]}
                      </td>
                    ))}
                  </tr>
                  <tr className="bg-[#FBF6E8]">
                    <td className="py-2.5 px-4 font-bold text-[#3A1B12]">Xếp loại chung</td>
                    {soldierEvaluations.map((ev) => (
                      <td
                        key={ev.soldier.id}
                        className={`py-2.5 px-4 text-center ${GRADE_TEXT_COLORS[ev.overall.grade]}`}
                      >
                        {GRADE_LABELS[ev.overall.grade]}
                        {ev.overall.completedCount > 0 ? ` · ${ev.overall.avgScore.toFixed(2)}đ` : ''}
                      </td>
                    ))}
                  </tr>
                  {comparedExercises.map((ex) => {
                    const winners = bestByExercise.get(ex.id);
                    return (
                      <tr key={ex.id} className="hover:bg-[#FFFDF8]">
                        <td className="py-2.5 px-4 font-medium text-[#3A1B12]">
                          <div>{ex.name}</div>
                          <div className="text-[11px] text-[#6B4E3D] font-normal">{ex.category}</div>
                        </td>
                        {soldierEvaluations.map((ev) => {
                          const r = ev.byEx.get(ex.id);
                          const isBest = winners?.has(ev.soldier.id);
                          return (
                            <td
                              key={ev.soldier.id}
                              className={`py-2.5 px-4 text-center ${isBest ? 'bg-[#ECFDF5]' : ''}`}
                            >
                              {!r ? (
                                <span className="text-[#869288]">—</span>
                              ) : r.isExempt ? (
                                <span className="text-[#9A6700] font-medium">Miễn</span>
                              ) : (
                                <div>
                                  <span className="font-mono tabular-nums font-semibold text-[#3A1B12]">
                                    {r.displayValue || formatMeasurementValue(r.rawValue, ex.unit)}
                                  </span>
                                  <div className={`text-[11px] ${GRADE_TEXT_COLORS[r.grade]}`}>
                                    {GRADE_LABELS[r.grade]}
                                    {isBest ? ' · Dẫn đầu' : ''}
                                  </div>
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Visual Comparison Charts */}
          {comparedExercises.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Overall Grade Points Comparison */}
              <div className="bg-white border border-[#DDD0B1] rounded-lg p-4">
                <h4 className="font-display text-sm font-bold text-[#3A1B12]">
                  So sánh mức xếp loại theo từng môn
                </h4>
                <p className="text-[11px] text-[#6B4E3D] mt-0.5 mb-3">
                  Quy đổi: Giỏi = 3 · Khá = 2 · Đạt = 1 · Chưa đạt = 0
                </p>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={gradeChartData} margin={{top: 8, right: 12, left: -12, bottom: 20}}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                      <XAxis
                        dataKey="exercise"
                        tick={{fontSize: 10, fill: 'var(--chart-axis-muted)'}}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                        height={46}
                      />
                      <YAxis
                        type="number"
                        domain={[0, 3]}
                        ticks={[0, 1, 2, 3]}
                        interval={0}
                        width={60}
                        tick={{fontSize: 10, fill: 'var(--chart-axis-muted)'}}
                        tickFormatter={(v) => {
                          const n = Number(v);
                          if (n === 3) return 'Giỏi (3)';
                          if (n === 2) return 'Khá (2)';
                          if (n === 1) return 'Đạt (1)';
                          return 'K.Đạt (0)';
                        }}
                      />
                      <Tooltip contentStyle={{fontSize: '12px', borderRadius: '6px'}} />
                      <Legend wrapperStyle={{fontSize: '11px'}} />
                      {soldierEvaluations.map((ev) => (
                        <Bar
                          key={ev.soldier.id}
                          dataKey={ev.soldier.id}
                          name={ev.soldier.fullName}
                          fill={ev.color}
                          radius={[3, 3, 0, 0]}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Single Exercise Raw Measurement Comparison */}
              {activeFocusedExercise && (
                <div className="bg-white border border-[#DDD0B1] rounded-lg p-4">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div>
                      <h4 className="font-display text-sm font-bold text-[#3A1B12]">
                        Đối chiếu thông số thực tế từng môn
                      </h4>
                      <p className="text-[11px] text-[#6B4E3D] mt-0.5">
                        {activeFocusedExercise.direction === 'lower_better'
                          ? 'Giá trị thấp hơn là thành tích tốt hơn'
                          : 'Giá trị cao hơn là thành tích tốt hơn'}
                      </p>
                    </div>
                    <select
                      value={activeFocusedExercise.id}
                      onChange={(e) => setFocusedExerciseId(e.target.value)}
                      className="px-2.5 py-1 text-xs bg-white border border-[#DDD0B1] rounded"
                    >
                      {comparedExercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={focusedExerciseChartData}
                        margin={{top: 8, right: 12, left: 6, bottom: 20}}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                        <XAxis
                          dataKey="name"
                          tick={{fontSize: 11, fill: 'var(--chart-axis-muted)'}}
                          interval={0}
                        />
                        <YAxis
                          type="number"
                          domain={focusedYAxis.domain}
                          ticks={focusedYAxis.ticks}
                          interval={0}
                          allowDecimals={
                            activeFocusedExercise.unit !== 'lan' &&
                            activeFocusedExercise.unit !== 'dat_khong_dat'
                          }
                          tick={{fontSize: 10, fill: 'var(--chart-axis-muted)'}}
                          width={54}
                          tickFormatter={(v) =>
                            formatAxisTickValue(
                              Number(v),
                              activeFocusedExercise.unit,
                              focusedYAxis.step
                            )
                          }
                        />
                        <Tooltip
                          contentStyle={{fontSize: '12px', borderRadius: '6px'}}
                          formatter={(value) => [
                            formatMeasurementValue(Number(value), activeFocusedExercise.unit),
                            activeFocusedExercise.name,
                          ]}
                        />
                        <Bar
                          dataKey="value"
                          name={activeFocusedExercise.name}
                          radius={[4, 4, 0, 0]}
                        >
                          {focusedExerciseChartData.map((entry, idx) => (
                            <Cell key={`cell-${idx}`} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
