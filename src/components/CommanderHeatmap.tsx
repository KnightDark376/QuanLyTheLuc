import React, {useMemo, useState} from 'react';
import {AlertTriangle, Grid3X3, UserX, X} from 'lucide-react';
import {HEALTH_CATEGORY_LABELS} from '../shared/scoring.ts';
import type {
  BootstrapSnapshot,
  Exercise,
  Soldier,
  TestSession,
  Unit,
} from '../shared/types.ts';

interface CommanderHeatmapProps {
  data: BootstrapSnapshot;
  activeSession: TestSession | undefined;
  onSelectSoldier: (soldier: Soldier) => void;
}

interface HeatmapCellStats {
  unitId: string;
  exerciseId: string;
  tested: number;
  passed: number;
  good: number;
  passRate: number | null;
  goodRate: number | null;
  failedSoldiers: Array<{soldier: Soldier; displayValue: string}>;
  untestedSoldiers: Soldier[];
  exemptCount: number;
}

export const CommanderHeatmap: React.FC<CommanderHeatmapProps> = ({
  data,
  activeSession,
  onSelectSoldier,
}) => {
  const [unitLevel, setUnitLevel] = useState<'company' | 'platoon'>('company');
  const [metric, setMetric] = useState<'passRate' | 'goodRate'>('passRate');
  const [selectedCell, setSelectedCell] = useState<{unitId: string; exerciseId: string} | null>(
    null
  );

  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u])), [data.units]);
  const exerciseMap = useMemo(
    () => new Map(data.exercises.map((e) => [e.id, e])),
    [data.exercises]
  );

  const targetUnits: Unit[] = useMemo(() => {
    const list = data.units.filter((u) => u.type === unitLevel);
    if (unitLevel === 'platoon') {
      return [...list].sort((a, b) => {
        const pA = unitMap.get(a.parentId || '')?.name || '';
        const pB = unitMap.get(b.parentId || '')?.name || '';
        return pA.localeCompare(pB, 'vi') || a.name.localeCompare(b.name, 'vi');
      });
    }
    return list;
  }, [data.units, unitLevel, unitMap]);

  const matrix = useMemo(() => {
    const cellMap = new Map<string, HeatmapCellStats>();
    if (!activeSession) return cellMap;

    const sessionResults = data.results.filter((r) => r.sessionId === activeSession.id);
    const resultByKey = new Map(
      sessionResults.map((r) => [`${r.soldierId}::${r.exerciseId}`, r])
    );

    for (const unit of targetUnits) {
      const unitSoldiers = data.soldiers.filter((s) =>
        unitLevel === 'company' ? s.companyId === unit.id : s.platoonId === unit.id
      );

      for (const ex of data.exercises) {
        let tested = 0;
        let passed = 0;
        let good = 0;
        let exemptCount = 0;
        const failedSoldiers: Array<{soldier: Soldier; displayValue: string}> = [];
        const untestedSoldiers: Soldier[] = [];

        for (const s of unitSoldiers) {
          const r = resultByKey.get(`${s.id}::${ex.id}`);
          const isExempt =
            s.healthCategory === 'tam_mien' ||
            s.exemptExerciseIds.includes(ex.id) ||
            Boolean(r?.isExempt);
          if (isExempt) {
            exemptCount++;
            continue;
          }
          if (!r || r.rawValue === null) {
            untestedSoldiers.push(s);
            continue;
          }
          tested++;
          if (r.grade !== 'khong_dat') passed++;
          else failedSoldiers.push({soldier: s, displayValue: r.displayValue || '—'});
          if (r.grade === 'gioi' || r.grade === 'kha') good++;
        }

        cellMap.set(`${unit.id}::${ex.id}`, {
          unitId: unit.id,
          exerciseId: ex.id,
          tested,
          passed,
          good,
          passRate: tested > 0 ? Math.round((passed / tested) * 100) : null,
          goodRate: tested > 0 ? Math.round((good / tested) * 100) : null,
          failedSoldiers,
          untestedSoldiers,
          exemptCount,
        });
      }
    }

    return cellMap;
  }, [activeSession, data.exercises, data.results, data.soldiers, targetUnits, unitLevel]);

  const activeDrilldown = useMemo(() => {
    if (!selectedCell) return null;
    const stats = matrix.get(`${selectedCell.unitId}::${selectedCell.exerciseId}`);
    if (!stats) return null;
    const unit = unitMap.get(selectedCell.unitId);
    const exercise = exerciseMap.get(selectedCell.exerciseId);
    if (!unit || !exercise) return null;
    return {stats, unit, exercise};
  }, [exerciseMap, matrix, selectedCell, unitMap]);

  if (!activeSession || targetUnits.length === 0 || data.exercises.length === 0) {
    return null;
  }

  const targetThreshold = data.settings.passRateTarget;

  const getCellStyle = (rate: number | null) => {
    if (rate === null) {
      return 'bg-[#F8F4EA] text-[#856A56] hover:bg-[#EFE7D3]';
    }
    const greenCut = metric === 'passRate' ? targetThreshold : 70;
    const amberCut = metric === 'passRate' ? 60 : 45;
    if (rate >= greenCut) {
      return 'bg-[#DCFCE7] text-[#14532D] hover:bg-[#BBF7D0]';
    }
    if (rate >= amberCut) {
      return 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]';
    }
    return 'bg-[#FEE2E2] text-[#991B1B] hover:bg-[#FECACA]';
  };

  const renderExerciseShortHeader = (ex: Exercise) => {
    return ex.name.length > 16 ? `${ex.name.slice(0, 15)}…` : ex.name;
  };

  return (
    <div className="bg-white border border-[#DDD0B1] rounded-lg p-5 sm:p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 pb-3.5 border-b border-[#EDE4CE]">
        <div>
          <div className="flex items-center gap-2">
            <Grid3X3 className="w-4 h-4 text-[#7C1D1B] shrink-0" />
            <h3 className="font-display text-base font-bold text-[#3A1B12]">
              Bản đồ nhiệt điểm yếu theo Đơn vị × Môn thi
            </h3>
          </div>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Phát hiện nhanh điểm yếu cục bộ theo từng đại đội/trung đội và nội dung thi. Bấm vào bất kỳ ô nào để xem ngay danh sách quân nhân chưa đạt hoặc chưa chấm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-0.5 bg-[#F4ECD8] border border-[#DDD0B1] rounded-md">
            <button
              type="button"
              onClick={() => {
                setUnitLevel('company');
                setSelectedCell(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                unitLevel === 'company'
                  ? 'bg-white text-[#7C1D1B] shadow-xs'
                  : 'text-[#6B4E3D] hover:text-[#3A1B12]'
              }`}
            >
              Theo Đại đội
            </button>
            <button
              type="button"
              onClick={() => {
                setUnitLevel('platoon');
                setSelectedCell(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                unitLevel === 'platoon'
                  ? 'bg-white text-[#7C1D1B] shadow-xs'
                  : 'text-[#6B4E3D] hover:text-[#3A1B12]'
              }`}
            >
              Theo Trung đội
            </button>
          </div>

          <div className="inline-flex items-center p-0.5 bg-[#F4ECD8] border border-[#DDD0B1] rounded-md">
            <button
              type="button"
              onClick={() => setMetric('passRate')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                metric === 'passRate'
                  ? 'bg-white text-[#7C1D1B] shadow-xs'
                  : 'text-[#6B4E3D] hover:text-[#3A1B12]'
              }`}
            >
              Tỷ lệ Đạt (%)
            </button>
            <button
              type="button"
              onClick={() => setMetric('goodRate')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                metric === 'goodRate'
                  ? 'bg-white text-[#7C1D1B] shadow-xs'
                  : 'text-[#6B4E3D] hover:text-[#3A1B12]'
              }`}
            >
              Khá – Giỏi (%)
            </button>
          </div>
        </div>
      </div>

      {/* Explicit Legend (never hue-only) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#4A2F24]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-[#DCFCE7] border border-[#86EFAC]" />
          {metric === 'passRate' ? `Đạt chuẩn (≥ ${targetThreshold}%)` : 'Khá–Giỏi tốt (≥ 70%)'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-[#FEF3C7] border border-[#FCD34D]" />
          {metric === 'passRate' ? `Cần lưu ý (60–${targetThreshold - 1}%)` : 'Trung bình (45–69%)'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-[#FEE2E2] border border-[#FCA5A5]" />
          {metric === 'passRate' ? 'Điểm yếu (< 60%)' : 'Thấp (< 45%)'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-[#F8F4EA] border border-[#DDD0B1]" />
          Chưa có điểm
        </span>
      </div>

      {/* Matrix Table */}
      <div className="overflow-x-auto border border-[#DDD0B1] rounded-lg">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1]">
              <th className="sticky left-0 z-10 bg-[#F4ECD8] py-2.5 px-3 text-left font-bold text-[#3A1B12] min-w-[140px] border-r border-[#DDD0B1]">
                {unitLevel === 'company' ? 'Đại đội' : 'Trung đội'}
              </th>
              {data.exercises.map((ex) => (
                <th
                  key={ex.id}
                  title={`${ex.name} (${ex.category})`}
                  className="py-2.5 px-2 text-center font-semibold text-[#4A2F24] min-w-[82px] border-r border-[#E7DCC0] last:border-r-0"
                >
                  <div className="leading-tight">{renderExerciseShortHeader(ex)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDE4CE]">
            {targetUnits.map((unit) => {
              const parentComp = unit.parentId ? unitMap.get(unit.parentId) : undefined;
              return (
                <tr key={unit.id}>
                  <td className="sticky left-0 z-10 bg-white py-2.5 px-3 border-r border-[#DDD0B1] align-middle">
                    <div className="font-semibold text-[#3A1B12] whitespace-nowrap">
                      {unit.name}
                    </div>
                    {parentComp && (
                      <div className="text-[10px] text-[#856A56] whitespace-nowrap">
                        {parentComp.name}
                      </div>
                    )}
                  </td>
                  {data.exercises.map((ex) => {
                    const stats = matrix.get(`${unit.id}::${ex.id}`);
                    const rate =
                      metric === 'passRate' ? (stats?.passRate ?? null) : (stats?.goodRate ?? null);
                    const numerator =
                      metric === 'passRate' ? (stats?.passed ?? 0) : (stats?.good ?? 0);
                    const tested = stats?.tested ?? 0;
                    const isSelected =
                      selectedCell?.unitId === unit.id && selectedCell?.exerciseId === ex.id;

                    return (
                      <td
                        key={ex.id}
                        className="p-1 border-r border-[#EDE4CE] last:border-r-0 text-center align-middle"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCell(
                              isSelected ? null : {unitId: unit.id, exerciseId: ex.id}
                            )
                          }
                          title={`${unit.name} — ${ex.name}: ${
                            rate !== null ? `${rate}% (${numerator}/${tested})` : 'Chưa có điểm'
                          }`}
                          className={`w-full min-h-[44px] px-1.5 py-1 rounded transition-all cursor-pointer flex flex-col items-center justify-center ${getCellStyle(
                            rate
                          )} ${isSelected ? 'ring-2 ring-[#7C1D1B] ring-offset-1' : ''}`}
                        >
                          <span className="font-mono tabular-nums font-bold text-xs leading-tight">
                            {rate !== null ? `${rate}%` : '—'}
                          </span>
                          <span className="font-mono tabular-nums text-[10px] opacity-80 leading-tight mt-0.5">
                            {tested > 0 ? `${numerator}/${tested}` : '0 chấm'}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Inline Drill-Down Drawer for Selected Cell */}
      {activeDrilldown && (
        <div className="bg-[#FFFDF8] border border-[#C9B37E] rounded-lg p-4 space-y-3">
          <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-[#EDE4CE]">
            <div>
              <h4 className="font-display text-sm font-bold text-[#3A1B12]">
                Chi tiết ô: {activeDrilldown.unit.name} × {activeDrilldown.exercise.name}
              </h4>
              <p className="text-xs text-[#6B4E3D] mt-0.5 font-mono tabular-nums">
                Đã chấm: {activeDrilldown.stats.tested} · Đạt: {activeDrilldown.stats.passed} (
                {activeDrilldown.stats.passRate !== null
                  ? `${activeDrilldown.stats.passRate}%`
                  : '—'}
                ) · Chưa đạt: {activeDrilldown.stats.failedSoldiers.length} · Chưa chấm:{' '}
                {activeDrilldown.stats.untestedSoldiers.length}
                {activeDrilldown.stats.exemptCount > 0
                  ? ` · Miễn: ${activeDrilldown.stats.exemptCount}`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCell(null)}
              aria-label="Đóng chi tiết"
              className="p-1.5 text-[#6B4E3D] hover:text-[#3A1B12] hover:bg-[#F4ECD8] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Failed Soldiers */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#B91C1C]">
                <AlertTriangle className="w-3.5 h-3.5" />
                Quân nhân Chưa đạt ({activeDrilldown.stats.failedSoldiers.length})
              </div>
              {activeDrilldown.stats.failedSoldiers.length === 0 ? (
                <p className="text-xs text-[#6B4E3D] bg-white border border-[#EDE4CE] rounded px-3 py-2">
                  Không có quân nhân chưa đạt ở môn này.
                </p>
              ) : (
                <div className="divide-y divide-[#EDE4CE] bg-white border border-[#FECACA] rounded overflow-hidden">
                  {activeDrilldown.stats.failedSoldiers.map(({soldier, displayValue}) => (
                    <button
                      key={soldier.id}
                      type="button"
                      onClick={() => onSelectSoldier(soldier)}
                      className="w-full px-3 py-2 text-left hover:bg-[#FEF2F2] flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                    >
                      <span className="truncate">
                        <span className="font-mono text-[#6B4E3D] mr-1.5">{soldier.code}</span>
                        <strong className="text-[#3A1B12]">{soldier.fullName}</strong>
                        <span className="text-[#6B4E3D]"> · {soldier.rank}</span>
                      </span>
                      <span className="font-mono tabular-nums font-bold text-[#B91C1C] shrink-0">
                        {displayValue}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Untested Soldiers */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#9A6700]">
                <UserX className="w-3.5 h-3.5" />
                Quân nhân Chưa chấm điểm ({activeDrilldown.stats.untestedSoldiers.length})
              </div>
              {activeDrilldown.stats.untestedSoldiers.length === 0 ? (
                <p className="text-xs text-[#6B4E3D] bg-white border border-[#EDE4CE] rounded px-3 py-2">
                  Toàn bộ quân số thuộc diện kiểm tra đã được chấm điểm môn này.
                </p>
              ) : (
                <div className="divide-y divide-[#EDE4CE] bg-white border border-[#E2D4B4] rounded overflow-hidden max-h-56 overflow-y-auto">
                  {activeDrilldown.stats.untestedSoldiers.map((soldier) => (
                    <button
                      key={soldier.id}
                      type="button"
                      onClick={() => onSelectSoldier(soldier)}
                      className="w-full px-3 py-2 text-left hover:bg-[#FBF6E8] flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                    >
                      <span className="truncate">
                        <span className="font-mono text-[#6B4E3D] mr-1.5">{soldier.code}</span>
                        <strong className="text-[#3A1B12]">{soldier.fullName}</strong>
                        <span className="text-[#6B4E3D]"> · {soldier.rank}</span>
                      </span>
                      <span className="text-[11px] text-[#6B4E3D] shrink-0">
                        {HEALTH_CATEGORY_LABELS[soldier.healthCategory]}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
