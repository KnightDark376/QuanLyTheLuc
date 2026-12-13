import React, {useEffect, useMemo, useState} from 'react';
import {ArrowLeftRight, GitCompareArrows, TrendingDown, TrendingUp} from 'lucide-react';
import {computeSessionComparison} from '../lib/analyticsHelpers.ts';
import {GRADE_LABELS, formatDateVi} from '../shared/scoring.ts';
import type {BootstrapSnapshot, Soldier} from '../shared/types.ts';

interface SessionComparisonPanelProps {
  data: BootstrapSnapshot;
  reportSoldiers: Soldier[];
  activeSessionId: string | null;
  scopeLabel: string;
  onSelectSoldier: (soldier: Soldier) => void;
}

export const SessionComparisonPanel: React.FC<SessionComparisonPanelProps> = ({
  data,
  reportSoldiers,
  activeSessionId,
  scopeLabel,
  onSelectSoldier,
}) => {
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);

  // Sessions sorted chronologically (oldest -> newest)
  const sortedSessions = useMemo(
    () => [...data.sessions].sort((a, b) => a.date.localeCompare(b.date)),
    [data.sessions]
  );

  const scoredSessionIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of data.results) {
      if (!r.isExempt && r.rawValue !== null) set.add(r.sessionId);
    }
    return set;
  }, [data.results]);

  const [sessionBId, setSessionBId] = useState<string>('');
  const [sessionAId, setSessionAId] = useState<string>('');

  // Initialize sensible defaults whenever activeSessionId or sessions list changes
  useEffect(() => {
    if (sortedSessions.length < 2) return;
    const scored = sortedSessions.filter((s) => scoredSessionIds.has(s.id));
    const pool = scored.length >= 2 ? scored : sortedSessions;

    const defaultB =
      (activeSessionId && pool.find((s) => s.id === activeSessionId)?.id) ||
      pool[pool.length - 1].id;
    const idxB = pool.findIndex((s) => s.id === defaultB);
    const defaultA = idxB > 0 ? pool[idxB - 1].id : pool[0].id;

    setSessionBId((prev) => (prev && sortedSessions.some((s) => s.id === prev) ? prev : defaultB));
    setSessionAId((prev) =>
      prev && sortedSessions.some((s) => s.id === prev) && prev !== defaultB ? prev : defaultA
    );
  }, [activeSessionId, scoredSessionIds, sortedSessions]);

  const sessionA = sortedSessions.find((s) => s.id === sessionAId) || sortedSessions[0];
  const sessionB =
    sortedSessions.find((s) => s.id === sessionBId) ||
    sortedSessions[sortedSessions.length - 1];

  const comparison = useMemo(() => {
    if (!sessionA || !sessionB || sessionA.id === sessionB.id) return null;
    return computeSessionComparison({
      sessionA,
      sessionB,
      soldiers: reportSoldiers,
      exercises: data.exercises,
      results: data.results,
    });
  }, [data.exercises, data.results, reportSoldiers, sessionA, sessionB]);

  if (sortedSessions.length < 2) {
    return (
      <div className="no-print bg-white border border-[#DDD0B1] rounded-lg p-5">
        <div className="flex items-center gap-2">
          <GitCompareArrows className="w-4 h-4 text-[#7C1D1B]" />
          <h3 className="font-display text-base font-bold text-[#3A1B12]">
            So sánh 2 đợt kiểm tra bất kỳ
          </h3>
        </div>
        <p className="text-xs text-[#6B4E3D] mt-1.5">
          Cần tối thiểu 2 đợt kiểm tra trong hệ thống để đối chiếu mức độ tiến bộ giữa hai kỳ.
        </p>
      </div>
    );
  }

  const formatDeltaPct = (val: number) => {
    if (Math.abs(val) < 0.05) return '0,0%';
    return `${val > 0 ? '+' : ''}${val.toFixed(1).replace('.', ',')}%`;
  };

  const handleSwap = () => {
    setSessionAId(sessionB.id);
    setSessionBId(sessionA.id);
  };

  return (
    <div className="no-print bg-white border border-[#DDD0B1] rounded-lg p-5 sm:p-6 space-y-5">
      {/* Header & Session Pickers */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-4 border-b border-[#EDE4CE]">
        <div>
          <div className="flex items-center gap-2">
            <GitCompareArrows className="w-4 h-4 text-[#7C1D1B] shrink-0" />
            <h3 className="font-display text-base font-bold text-[#3A1B12]">
              So sánh 2 đợt kiểm tra & Top tiến bộ
            </h3>
          </div>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Đối chiếu biến động toàn diện theo phạm vi <strong className="text-[#3A1B12]">{scopeLabel}</strong> giữa hai đợt bất kỳ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#6B4E3D] whitespace-nowrap">Đợt mốc (A):</span>
            <select
              value={sessionA?.id || ''}
              onChange={(e) => setSessionAId(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-[#DDD0B1] rounded text-[#3A1B12] max-w-[230px]"
            >
              {sortedSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({formatDateVi(s.date)})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            title="Hoán đổi Đợt A và Đợt B"
            className="p-1.5 bg-[#FBF6E8] border border-[#DDD0B1] hover:bg-[#EDE2C6] text-[#3A1B12] rounded cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#6B4E3D] whitespace-nowrap">Đợt so sánh (B):</span>
            <select
              value={sessionB?.id || ''}
              onChange={(e) => setSessionBId(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-[#DDD0B1] rounded text-[#3A1B12] max-w-[230px]"
            >
              {sortedSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({formatDateVi(s.date)})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!comparison ? (
        <div className="py-6 text-center text-xs text-[#6B4E3D]">
          Vui lòng chọn 2 đợt kiểm tra khác nhau để xem phân tích biến động.
        </div>
      ) : (
        <>
          {/* 4 Delta KPI Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#FFFDF8] border border-[#EDE4CE] rounded-lg px-3.5 py-3">
              <p className="text-[11px] text-[#6B4E3D]">Biến động Tỷ lệ Đạt</p>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span
                  className={`font-mono tabular-nums text-lg font-bold ${
                    comparison.passRateDelta > 0
                      ? 'text-[#1F6B3B]'
                      : comparison.passRateDelta < 0
                        ? 'text-[#B91C1C]'
                        : 'text-[#3A1B12]'
                  }`}
                >
                  {formatDeltaPct(comparison.passRateDelta)}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#6B4E3D]">
                  {comparison.passRateA}% → {comparison.passRateB}%
                </span>
              </div>
            </div>

            <div className="bg-[#FFFDF8] border border-[#EDE4CE] rounded-lg px-3.5 py-3">
              <p className="text-[11px] text-[#6B4E3D]">Biến động Khá – Giỏi</p>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span
                  className={`font-mono tabular-nums text-lg font-bold ${
                    comparison.goodRateDelta > 0
                      ? 'text-[#1F6B3B]'
                      : comparison.goodRateDelta < 0
                        ? 'text-[#B91C1C]'
                        : 'text-[#3A1B12]'
                  }`}
                >
                  {formatDeltaPct(comparison.goodRateDelta)}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#6B4E3D]">
                  {comparison.goodRateA}% → {comparison.goodRateB}%
                </span>
              </div>
            </div>

            <div className="bg-[#FFFDF8] border border-[#EDE4CE] rounded-lg px-3.5 py-3">
              <p className="text-[11px] text-[#6B4E3D]">Biến động Xếp loại Giỏi</p>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span
                  className={`font-mono tabular-nums text-lg font-bold ${
                    comparison.gioiRateDelta > 0
                      ? 'text-[#1F6B3B]'
                      : comparison.gioiRateDelta < 0
                        ? 'text-[#B91C1C]'
                        : 'text-[#3A1B12]'
                  }`}
                >
                  {formatDeltaPct(comparison.gioiRateDelta)}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#6B4E3D]">
                  {comparison.gioiRateA}% → {comparison.gioiRateB}%
                </span>
              </div>
            </div>

            <div className="bg-[#FFFDF8] border border-[#EDE4CE] rounded-lg px-3.5 py-3">
              <p className="text-[11px] text-[#6B4E3D]">
                Chuyển bậc ({comparison.matchedSoldiers} QN chung)
              </p>
              <div className="mt-1 flex items-center gap-3 font-mono tabular-nums text-sm font-bold">
                <span className="text-[#1F6B3B]">▲ {comparison.upgradedCount} tăng</span>
                <span className="text-[#6B4E3D] font-normal">·</span>
                <span className={comparison.downgradedCount > 0 ? 'text-[#B91C1C]' : 'text-[#6B4E3D]'}>
                  ▼ {comparison.downgradedCount} tụt
                </span>
              </div>
            </div>
          </div>

          {/* Per-Exercise Average Comparison + Top Movers */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* 12-Exercise Delta Table */}
            <div className="xl:col-span-7 border border-[#EDE4CE] rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 bg-[#FBF6E8] border-b border-[#EDE4CE] flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#3A1B12]">
                  Biến động thành tích trung bình 12 nội dung
                </span>
                <span className="text-[11px] font-mono text-[#6B4E3D]">
                  {formatDateVi(sessionA.date)} → {formatDateVi(sessionB.date)}
                </span>
              </div>
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#F4ECD8] border-b border-[#DDD0B1] text-[11px] font-semibold text-[#6B4E3D]">
                    <tr>
                      <th className="py-2 px-3">Nội dung</th>
                      <th className="py-2 px-2.5 text-right whitespace-nowrap">TB Đợt A</th>
                      <th className="py-2 px-2.5 text-right whitespace-nowrap">TB Đợt B</th>
                      <th className="py-2 px-2.5 text-right whitespace-nowrap">Chênh lệch</th>
                      <th className="py-2 px-3 text-right whitespace-nowrap">Δ % Đạt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDE4CE]">
                    {comparison.exerciseDeltas.map((item) => (
                      <tr key={item.exercise.id} className="hover:bg-[#FBF7EC]">
                        <td className="py-2 px-3 font-medium text-[#3A1B12]">
                          {item.exercise.name}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#6B4E3D] whitespace-nowrap">
                          {item.avgDisplayA}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold text-[#3A1B12] whitespace-nowrap">
                          {item.avgDisplayB}
                        </td>
                        <td
                          className={`py-2 px-2.5 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                            item.trend === 'improved'
                              ? 'text-[#1F6B3B]'
                              : item.trend === 'declined'
                                ? 'text-[#B91C1C]'
                                : 'text-[#6B4E3D]'
                          }`}
                        >
                          {item.deltaLabel}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                            item.passRateDelta === null || Math.abs(item.passRateDelta) < 0.05
                              ? 'text-[#6B4E3D]'
                              : item.passRateDelta > 0
                                ? 'text-[#1F6B3B]'
                                : 'text-[#B91C1C]'
                          }`}
                        >
                          {item.passRateDelta === null ? '—' : formatDeltaPct(item.passRateDelta)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Top 5 Improved & Top 5 Declined */}
            <div className="xl:col-span-5 space-y-4">
              {/* Top Improved */}
              <div className="border border-[#EDE4CE] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F0FDF4] border-b border-[#BBF7D0] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14532D]">
                    <TrendingUp className="w-3.5 h-3.5" />
                    Top tiến bộ nổi bật nhất
                  </span>
                  <span className="text-[11px] font-mono text-[#1F6B3B]">
                    {comparison.topImproved.length} quân nhân
                  </span>
                </div>
                {comparison.topImproved.length === 0 ? (
                  <p className="p-3.5 text-xs text-[#6B4E3D]">
                    Chưa ghi nhận quân nhân tăng điểm giữa 2 đợt này.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EDE4CE]">
                    {comparison.topImproved.map((m) => (
                      <button
                        key={m.soldier.id}
                        type="button"
                        onClick={() => onSelectSoldier(m.soldier)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#FBF7EC] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#3A1B12] truncate hover:underline">
                            {m.soldier.rank} {m.soldier.fullName}
                          </p>
                          <p className="text-[11px] text-[#6B4E3D] truncate">
                            {unitMap.get(m.soldier.companyId)} · {m.highlight}
                          </p>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          <div className="text-xs font-bold text-[#1F6B3B]">
                            {m.scoreDelta >= 0 ? '+' : ''}
                            {m.scoreDelta.toFixed(2).replace('.', ',')} ĐTB
                          </div>
                          <div className="text-[10.5px] text-[#6B4E3D]">
                            {GRADE_LABELS[m.gradeA]} → {GRADE_LABELS[m.gradeB]}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Declined */}
              <div className="border border-[#EDE4CE] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#FEF2F2] border-b border-[#FECACA] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7F1D1D]">
                    <TrendingDown className="w-3.5 h-3.5" />
                    Giảm phong độ cần lưu ý
                  </span>
                  <span className="text-[11px] font-mono text-[#B91C1C]">
                    {comparison.topDeclined.length} quân nhân
                  </span>
                </div>
                {comparison.topDeclined.length === 0 ? (
                  <p className="p-3.5 text-xs text-[#6B4E3D]">
                    Không có quân nhân giảm phong độ giữa 2 đợt này.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EDE4CE]">
                    {comparison.topDeclined.map((m) => (
                      <button
                        key={m.soldier.id}
                        type="button"
                        onClick={() => onSelectSoldier(m.soldier)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#FBF7EC] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#3A1B12] truncate hover:underline">
                            {m.soldier.rank} {m.soldier.fullName}
                          </p>
                          <p className="text-[11px] text-[#6B4E3D] truncate">
                            {unitMap.get(m.soldier.companyId)} · {m.highlight}
                          </p>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          <div className="text-xs font-bold text-[#B91C1C]">
                            {m.scoreDelta.toFixed(2).replace('.', ',')} ĐTB
                          </div>
                          <div className="text-[10.5px] text-[#6B4E3D]">
                            {GRADE_LABELS[m.gradeA]} → {GRADE_LABELS[m.gradeB]}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
