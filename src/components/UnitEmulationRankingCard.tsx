import React, {useMemo, useState} from 'react';
import {Award, ChevronRight, Medal} from 'lucide-react';
import {computeUnitEmulationRanking} from '../lib/analyticsHelpers.ts';
import type {BootstrapSnapshot, Unit} from '../shared/types.ts';

interface UnitEmulationRankingCardProps {
  data: BootstrapSnapshot;
  targetSessionId: string | null;
  companyFilterId: string;
  platoonFilterId: string;
  onSelectUnitFilter: (unit: Unit) => void;
}

export const UnitEmulationRankingCard: React.FC<UnitEmulationRankingCardProps> = ({
  data,
  targetSessionId,
  companyFilterId,
  platoonFilterId,
  onSelectUnitFilter,
}) => {
  const [level, setLevel] = useState<'company' | 'platoon'>('company');

  const rows = useMemo(
    () =>
      computeUnitEmulationRanking({
        units: data.units,
        soldiers: data.soldiers,
        exercises: data.exercises,
        results: data.results,
        targetSessionId,
        level,
        companyFilterId,
      }),
    [companyFilterId, data.exercises, data.results, data.soldiers, data.units, level, targetSessionId]
  );

  if (!targetSessionId || rows.length === 0) {
    return null;
  }

  const target = data.settings.passRateTarget;

  return (
    <div className="no-print bg-white border border-[#DDD0B1] rounded-lg p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3.5 border-b border-[#EDE4CE]">
        <div>
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#7C1D1B] shrink-0" />
            <h3 className="font-display text-base font-bold text-[#3A1B12]">
              Bảng xếp hạng thi đua đơn vị
            </h3>
          </div>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Xếp hạng theo thứ tự ưu tiên: Tỷ lệ Đạt → Tỷ lệ Khá–Giỏi → Điểm trung bình · Bấm vào đơn vị để lọc nhanh báo cáo
          </p>
        </div>

        <div className="inline-flex items-center p-0.5 bg-[#F4ECD8] border border-[#DDD0B1] rounded-md self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setLevel('company')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
              level === 'company'
                ? 'bg-white text-[#7C1D1B] shadow-xs'
                : 'text-[#6B4E3D] hover:text-[#3A1B12]'
            }`}
          >
            Cấp Đại đội
          </button>
          <button
            type="button"
            onClick={() => setLevel('platoon')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
              level === 'platoon'
                ? 'bg-white text-[#7C1D1B] shadow-xs'
                : 'text-[#6B4E3D] hover:text-[#3A1B12]'
            }`}
          >
            Cấp Trung đội
          </button>
        </div>
      </div>

      {/* Composition Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B4E3D]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs" style={{backgroundColor: 'var(--chart-gioi)'}} />
            Giỏi
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs" style={{backgroundColor: 'var(--chart-kha)'}} />
            Khá
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs" style={{backgroundColor: 'var(--chart-dat)'}} />
            Đạt
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs" style={{backgroundColor: 'var(--chart-crimson)'}} />
            Không đạt
          </span>
        </div>
        <span className="font-mono tabular-nums">Chỉ tiêu Đạt: ≥ {target}%</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-[11px] font-semibold text-[#6B4E3D]">
              <th className="py-2.5 px-3 text-center w-14">Hạng</th>
              <th className="py-2.5 px-3 min-w-[170px]">Đơn vị & Chỉ huy</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Đã chấm</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Tỷ lệ Đạt</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Khá – Giỏi</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">ĐTB</th>
              <th className="py-2.5 px-3 min-w-[220px]">Cơ cấu xếp loại (G / K / Đ / KĐ)</th>
              <th className="py-2.5 px-2 w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDE4CE]">
            {rows.map((row) => {
              const isSelected =
                (level === 'company' && companyFilterId === row.unit.id && platoonFilterId === 'all') ||
                (level === 'platoon' && platoonFilterId === row.unit.id);
              const pct = (n: number) => (row.tested > 0 ? (n / row.tested) * 100 : 0);

              return (
                <tr
                  key={row.unit.id}
                  onClick={() => onSelectUnitFilter(row.unit)}
                  className={`transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#FBF6E8]' : 'hover:bg-[#FBF7EC]'
                  }`}
                >
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums font-bold">
                    {row.rank === 1 ? (
                      <span className="inline-flex items-center gap-0.5 text-[#9A6700]">
                        <Medal className="w-3.5 h-3.5" />
                        #1
                      </span>
                    ) : row.rank !== null ? (
                      <span className="text-[#3A1B12]">#{row.rank}</span>
                    ) : (
                      <span className="text-[#869288]">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-[#3A1B12] flex items-center gap-1.5">
                      <span>{row.unit.name}</span>
                      {row.parentName && (
                        <span className="text-[11px] font-normal text-[#6B4E3D]">
                          · {row.parentName}
                        </span>
                      )}
                    </div>
                    {row.unit.commanderName && (
                      <div className="text-[11px] text-[#856A56] mt-0.5">
                        Chỉ huy: {row.unit.commanderName}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4A2F24] whitespace-nowrap">
                    {row.tested}/{row.total}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                      row.tested === 0
                        ? 'text-[#869288]'
                        : row.passRate >= target
                          ? 'text-[#1F6B3B]'
                          : 'text-[#B91C1C]'
                    }`}
                  >
                    {row.tested > 0 ? `${row.passRate.toFixed(1).replace('.', ',')}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#1D5B8C] whitespace-nowrap">
                    {row.tested > 0 ? `${row.goodRate.toFixed(1).replace('.', ',')}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#3A1B12] whitespace-nowrap">
                    {row.tested > 0 ? row.avgScore.toFixed(2).replace('.', ',') : '—'}
                  </td>
                  <td className="py-2.5 px-3">
                    {row.tested === 0 ? (
                      <span className="text-[11px] text-[#869288]">Chưa có dữ liệu chấm</span>
                    ) : (
                      <div className="space-y-1">
                        <div className="h-2.5 w-full rounded-sm overflow-hidden flex bg-[#EFE7D3]">
                          {row.gioi > 0 && (
                            <div
                              style={{
                                width: `${pct(row.gioi)}%`,
                                backgroundColor: 'var(--chart-gioi)',
                              }}
                              title={`Giỏi: ${row.gioi}`}
                            />
                          )}
                          {row.kha > 0 && (
                            <div
                              style={{
                                width: `${pct(row.kha)}%`,
                                backgroundColor: 'var(--chart-kha)',
                              }}
                              title={`Khá: ${row.kha}`}
                            />
                          )}
                          {row.dat > 0 && (
                            <div
                              style={{
                                width: `${pct(row.dat)}%`,
                                backgroundColor: 'var(--chart-dat)',
                              }}
                              title={`Đạt: ${row.dat}`}
                            />
                          )}
                          {row.khongDat > 0 && (
                            <div
                              style={{
                                width: `${pct(row.khongDat)}%`,
                                backgroundColor: 'var(--chart-crimson)',
                              }}
                              title={`Không đạt: ${row.khongDat}`}
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10.5px] font-mono tabular-nums text-[#6B4E3D]">
                          <span className="text-[#1F6B3B] font-semibold">G:{row.gioi}</span>
                          <span>·</span>
                          <span className="text-[#1D5B8C] font-semibold">K:{row.kha}</span>
                          <span>·</span>
                          <span className="text-[#9A6700] font-semibold">Đ:{row.dat}</span>
                          <span>·</span>
                          <span
                            className={
                              row.khongDat > 0 ? 'text-[#B91C1C] font-semibold' : 'text-[#869288]'
                            }
                          >
                            KĐ:{row.khongDat}
                          </span>
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#856A56]">
                    <ChevronRight className="w-3.5 h-3.5 inline" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
