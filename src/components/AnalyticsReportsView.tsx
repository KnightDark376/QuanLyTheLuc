import React, {useMemo, useState} from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {CalendarDays, Download, Printer, Trophy} from 'lucide-react';
import {exportMonthlyPeriodicReportToExcel, exportSessionToExcel} from '../lib/exportExcel.ts';
import {
  GRADE_LABELS,
  computePeriodicMonthlyOrdinals,
  evaluateOverallSoldierGrade,
  formatBirthDate,
  formatDateVi,
  getPeriodicMonthGroups,
} from '../shared/scoring.ts';
import type {BootstrapSnapshot, GradeLevel} from '../shared/types.ts';

interface AnalyticsReportsViewProps {
  data: BootstrapSnapshot;
  onToast: (msg: string) => void;
}

const GRADE_STYLE: Record<GradeLevel, string> = {
  gioi: 'text-[#1F6B3B] font-semibold',
  kha: 'text-[#1D5B8C] font-semibold',
  dat: 'text-[#9A6700] font-medium',
  khong_dat: 'text-[#B91C1C] font-semibold',
  mien: 'text-[#6B4E3D]',
  chua_nhap: 'text-[#869288]',
};

export const AnalyticsReportsView: React.FC<AnalyticsReportsViewProps> = ({data, onToast}) => {
  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);

  const periodicOrdinals = useMemo(
    () => computePeriodicMonthlyOrdinals(data.sessions),
    [data.sessions]
  );
  const periodicMonthGroups = useMemo(
    () => getPeriodicMonthGroups(data.sessions),
    [data.sessions]
  );

  const [reportMode, setReportMode] = useState<'session' | 'monthly_periodic'>('session');
  const [sessionId, setSessionId] = useState<string>(
    data.sessions.find((s) => s.status === 'active' || s.status === 'completed')?.id ||
      data.sessions[0]?.id ||
      ''
  );
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(
    () => periodicMonthGroups[0]?.monthKey || ''
  );
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [exporting, setExporting] = useState(false);

  const selectedSession = useMemo(
    () => data.sessions.find((s) => s.id === sessionId) || data.sessions[0],
    [data.sessions, sessionId]
  );

  const selectedMonthGroup = useMemo(() => {
    if (periodicMonthGroups.length === 0) return null;
    return (
      periodicMonthGroups.find((g) => g.monthKey === selectedMonthKey) || periodicMonthGroups[0]
    );
  }, [periodicMonthGroups, selectedMonthKey]);

  const reportSoldiers = useMemo(
    () =>
      data.soldiers.filter(
        (s) => companyFilter === 'all' || s.companyId === companyFilter
      ),
    [data.soldiers, companyFilter]
  );

  const mandatoryExercises = useMemo(
    () => data.exercises.filter((e) => e.isMandatory),
    [data.exercises]
  );

  // Exercises to display in monthly periodic report: mandatory + any exercise tested in that month
  const monthlyExercises = useMemo(() => {
    if (!selectedMonthGroup) return mandatoryExercises;
    const sessionIds = new Set(selectedMonthGroup.rounds.map((r) => r.session.id));
    const testedExIds = new Set(
      data.results
        .filter((r) => sessionIds.has(r.sessionId) && !r.isExempt && r.rawValue !== null)
        .map((r) => r.exerciseId)
    );
    const list = data.exercises.filter((e) => e.isMandatory || testedExIds.has(e.id));
    return list.length > 0 ? list : mandatoryExercises;
  }, [data.exercises, data.results, mandatoryExercises, selectedMonthGroup]);

  // Trend chart across sessions chronologically
  const trendData = useMemo(() => {
    const sorted = [...data.sessions].sort((a, b) => a.date.localeCompare(b.date));
    return sorted
      .map((ses) => {
        const sesRes = data.results.filter((r) => r.sessionId === ses.id);
        let tested = 0;
        let passed = 0;
        let good = 0;
        for (const s of reportSoldiers) {
          const ev = evaluateOverallSoldierGrade(
            s,
            sesRes.filter((r) => r.soldierId === s.id),
            data.exercises
          );
          if (['gioi', 'kha', 'dat', 'khong_dat'].includes(ev.grade)) {
            tested++;
            if (ev.grade !== 'khong_dat') passed++;
            if (ev.grade === 'gioi' || ev.grade === 'kha') good++;
          }
        }
        const pInfo = periodicOrdinals.get(ses.id);
        return {
          name: pInfo ? `${ses.date.slice(5, 7)}/${ses.date.slice(2, 4)} (L${pInfo.roundNumber})` : ses.date.slice(0, 7),
          title: ses.title,
          tested,
          'Tỷ lệ Đạt (%)': tested > 0 ? Math.round((passed / tested) * 1000) / 10 : 0,
          'Khá – Giỏi (%)': tested > 0 ? Math.round((good / tested) * 1000) / 10 : 0,
        };
      })
      .filter((d) => d.tested > 0);
  }, [data.exercises, data.results, data.sessions, periodicOrdinals, reportSoldiers]);

  // Single-session report rows + leaderboard
  const sessionRows = useMemo(() => {
    if (!selectedSession) return [];
    const sesRes = data.results.filter((r) => r.sessionId === selectedSession.id);
    return reportSoldiers.map((soldier) => {
      const sRes = sesRes.filter((r) => r.soldierId === soldier.id);
      const byEx = new Map(sRes.map((r) => [r.exerciseId, r]));
      const overall = evaluateOverallSoldierGrade(soldier, sRes, data.exercises);
      const run100 = byEx.get('ex_100m')?.rawValue ?? 99;
      const run3000 = byEx.get('ex_3000m')?.rawValue ?? 9999;
      const xadon = byEx.get('ex_xadon')?.rawValue ?? 0;
      const rankIndex = overall.avgScore * 100 + xadon * 2 - run100 - run3000 / 120;
      return {soldier, byEx, overall, rankIndex};
    });
  }, [data.exercises, data.results, reportSoldiers, selectedSession]);

  // Monthly periodic multi-round rows
  const monthlyRows = useMemo(() => {
    if (!selectedMonthGroup) return [];
    return reportSoldiers.map((soldier) => {
      const perRound = selectedMonthGroup.rounds.map((r) => {
        const sRes = data.results.filter(
          (res) => res.sessionId === r.session.id && res.soldierId === soldier.id
        );
        const byEx = new Map(sRes.map((res) => [res.exerciseId, res]));
        const overall = evaluateOverallSoldierGrade(soldier, sRes, data.exercises);
        return {
          round: r,
          byEx,
          overall,
        };
      });

      const lastGradedRound = [...perRound]
        .reverse()
        .find((p) => p.overall.grade !== 'chua_nhap');
      const latestGraded: GradeLevel = lastGradedRound
        ? lastGradedRound.overall.grade
        : 'chua_nhap';
      const latestAvg = lastGradedRound ? lastGradedRound.overall.avgScore : 0;

      const lastRound = lastGradedRound || perRound[perRound.length - 1];
      const run100 = lastRound?.byEx.get('ex_100m')?.rawValue ?? 99;
      const run3000 = lastRound?.byEx.get('ex_3000m')?.rawValue ?? 9999;
      const xadon = lastRound?.byEx.get('ex_xadon')?.rawValue ?? 0;
      const rankIndex = latestAvg * 100 + xadon * 2 - run100 - run3000 / 120;

      return {
        soldier,
        perRound,
        latestGraded,
        rankIndex,
      };
    });
  }, [data.exercises, data.results, reportSoldiers, selectedMonthGroup]);

  const leaderboard = useMemo(() => {
    if (reportMode === 'monthly_periodic') {
      return [...monthlyRows]
        .filter((r) => r.latestGraded === 'gioi' || r.latestGraded === 'kha')
        .sort((a, b) => b.rankIndex - a.rankIndex)
        .slice(0, 8)
        .map((r) => {
          const lastWithData = [...r.perRound].reverse().find((p) => p.overall.grade !== 'chua_nhap') || r.perRound[r.perRound.length - 1];
          return {
            soldier: r.soldier,
            grade: r.latestGraded,
            run100: lastWithData?.byEx.get('ex_100m')?.displayValue || '—',
            xadon: lastWithData?.byEx.get('ex_xadon')?.displayValue || '—',
          };
        });
    }
    return [...sessionRows]
      .filter((r) => r.overall.grade === 'gioi' || r.overall.grade === 'kha')
      .sort((a, b) => b.rankIndex - a.rankIndex)
      .slice(0, 8)
      .map((r) => ({
        soldier: r.soldier,
        grade: r.overall.grade,
        run100: r.byEx.get('ex_100m')?.displayValue || '—',
        xadon: r.byEx.get('ex_xadon')?.displayValue || '—',
      }));
  }, [monthlyRows, reportMode, sessionRows]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      if (reportMode === 'monthly_periodic') {
        if (!selectedMonthGroup) {
          onToast('Chưa có đợt kiểm tra định kỳ nào trong tháng để xuất.');
          return;
        }
        await exportMonthlyPeriodicReportToExcel({
          settings: data.settings,
          monthKey: selectedMonthGroup.monthKey,
          monthLabel: selectedMonthGroup.monthLabel,
          rounds: selectedMonthGroup.rounds.map((r) => ({
            session: r.session,
            roundNumber: r.roundNumber,
          })),
          soldiers: reportSoldiers,
          units: data.units,
          exercises: monthlyExercises,
          allExercises: data.exercises,
          results: data.results,
        });
        onToast(
          `Đã xuất Excel báo cáo định kỳ ${selectedMonthGroup.monthLabel} (${selectedMonthGroup.rounds.length} lần kiểm tra)`
        );
      } else {
        if (!selectedSession) return;
        const pInfo = periodicOrdinals.get(selectedSession.id);
        await exportSessionToExcel({
          settings: data.settings,
          session: selectedSession,
          soldiers: reportSoldiers,
          units: data.units,
          exercises: mandatoryExercises,
          results: data.results,
          roundLabel: pInfo?.fullLabel,
        });
        onToast('Đã xuất tệp Excel (.xlsx) thành công');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Xuất Excel thất bại');
    } finally {
      setExporting(false);
    }
  };

  const canExportOrPrint =
    reportMode === 'monthly_periodic' ? Boolean(selectedMonthGroup) : Boolean(selectedSession);

  return (
    <div className="space-y-6">
      {/* Controls Bar (hidden when printing) */}
      <div className="no-print flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#3A1B12]">
            Phân tích tiến bộ, Xếp hạng & Xuất báo cáo
          </h2>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Theo dõi xu hướng toàn đơn vị, xuất bảng tính Excel theo từng đợt hoặc tổng hợp định kỳ hàng tháng
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Report Mode Switcher */}
          <select
            value={reportMode}
            onChange={(e) => setReportMode(e.target.value as 'session' | 'monthly_periodic')}
            className="px-3 py-1.5 text-sm font-medium bg-[#FBF6E8] text-[#3A1B12] border border-[#C9B37E] rounded focus:outline-none focus:border-[#7C1D1B]"
          >
            <option value="session">Báo cáo theo từng đợt</option>
            <option value="monthly_periodic">Báo cáo định kỳ theo tháng</option>
          </select>

          {reportMode === 'monthly_periodic' ? (
            <select
              value={selectedMonthGroup?.monthKey || ''}
              onChange={(e) => setSelectedMonthKey(e.target.value)}
              disabled={periodicMonthGroups.length === 0}
              className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
            >
              {periodicMonthGroups.length === 0 ? (
                <option value="">Chưa có đợt định kỳ nào</option>
              ) : (
                periodicMonthGroups.map((g) => (
                  <option key={g.monthKey} value={g.monthKey}>
                    {g.monthLabel} — {g.rounds.length} lần kiểm tra
                  </option>
                ))
              )}
            </select>
          ) : (
            <select
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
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
          )}

          <select
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
          >
            <option value="all">Toàn đơn vị</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleExportExcel}
            disabled={!canExportOrPrint || exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#7C1D1B] hover:bg-[#5E1312] disabled:opacity-50 text-white text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Đang xuất...' : 'Xuất Excel'}
          </button>

          <button
            onClick={() => window.print()}
            disabled={!canExportOrPrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-[#DDD0B1] hover:bg-[#EDE2C6] disabled:opacity-50 text-[#3A1B12] text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            In biên bản
          </button>
        </div>
      </div>

      {/* Monthly Periodic Rounds Summary Strip */}
      {reportMode === 'monthly_periodic' && (
        <div className="no-print bg-[#FBF6E8] border border-[#C9B37E] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CalendarDays className="w-4 h-4 text-[#7C1D1B] mt-0.5 shrink-0" />
            <div>
              {selectedMonthGroup ? (
                <>
                  <p className="text-xs font-bold text-[#7C1D1B]">
                    Báo cáo định kỳ {selectedMonthGroup.monthLabel} — Tổng hợp {selectedMonthGroup.rounds.length} lần kiểm tra
                  </p>
                  <p className="text-xs text-[#4A2F24] mt-0.5">
                    {selectedMonthGroup.rounds
                      .map((r) => `${r.shortLabel} (${r.dateVi}): ${r.session.title}`)
                      .join(' · ')}
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#6B4E3D]">
                  Chưa có đợt kiểm tra loại "Định kỳ hàng tháng" nào. Hãy tạo đợt kiểm tra định kỳ trong tab Lịch kiểm tra.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Charts + Leaderboard (hidden on print so printed output is a clean military report sheet) */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#DDD0B1] rounded-lg p-6">
          <h3 className="font-display text-base font-bold text-[#3A1B12]">
            Xu hướng tiến bộ qua các đợt kiểm tra
          </h3>
          <p className="text-xs text-[#6B4E3D] mb-4">
            Biến động Tỷ lệ Đạt yêu cầu và Tỷ lệ Khá – Giỏi (%) theo thời gian
          </p>
          {trendData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-[#6B4E3D]">
              Chưa đủ dữ liệu điểm qua các đợt kiểm tra để vẽ biểu đồ xu hướng.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{top: 8, right: 20, left: -10, bottom: 0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7DCC0" vertical={false} />
                  <XAxis dataKey="name" tick={{fontSize: 11, fill: '#6B4E3D'}} />
                  <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" tick={{fontSize: 12, fill: '#6B4E3D'}} />
                  <Tooltip contentStyle={{fontSize: '12px', borderRadius: '6px'}} />
                  <Legend wrapperStyle={{fontSize: '12px'}} />
                  <Line
                    type="linear"
                    dataKey="Tỷ lệ Đạt (%)"
                    stroke="#7C1D1B"
                    strokeWidth={2.5}
                    dot={{r: 4}}
                  />
                  <Line
                    type="linear"
                    dataKey="Khá – Giỏi (%)"
                    stroke="#A87412"
                    strokeWidth={2}
                    dot={{r: 4}}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Top Performers Leaderboard */}
        <div className="lg:col-span-5 bg-white border border-[#DDD0B1] rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#3A1B12]">
                {reportMode === 'monthly_periodic' && selectedMonthGroup
                  ? `Quân nhân tiêu biểu ${selectedMonthGroup.monthLabel}`
                  : 'Quân nhân tiêu biểu đợt này'}
              </h3>
              <p className="text-xs text-[#6B4E3D]">
                Xếp hạng theo điểm trung bình và thành tích vượt chuẩn
              </p>
            </div>
            <Trophy className="w-4 h-4 text-[#A87412]" />
          </div>

          {leaderboard.length === 0 ? (
            <p className="text-sm text-[#6B4E3D] py-10 text-center">
              Chưa có quân nhân đạt xếp loại Khá/Giỏi trong kỳ báo cáo này.
            </p>
          ) : (
            <div className="divide-y divide-[#EDE4CE]">
              {leaderboard.map((row, idx) => (
                <div key={row.soldier.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#6B4E3D] w-5 text-right">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#3A1B12] truncate">
                        {row.soldier.rank} {row.soldier.fullName}
                      </p>
                      <p className="text-xs text-[#6B4E3D] truncate">
                        {unitMap.get(row.soldier.companyId)} · 100m:{' '}
                        <span className="font-mono">{row.run100}</span> · Xà:{' '}
                        <span className="font-mono">{row.xadon}</span>
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs whitespace-nowrap ${GRADE_STYLE[row.grade]}`}>
                    {GRADE_LABELS[row.grade]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Official Military Print Header (Visible only in @media print) */}
      {canExportOrPrint && (
        <div className="print-only mb-4">
          <div className="flex justify-between items-start text-center mb-4">
            <div className="w-1/2">
              <div className="font-bold uppercase text-xs">{data.settings.parentUnitName}</div>
              <div className="font-bold uppercase text-sm underline">{data.settings.unitName}</div>
            </div>
            <div className="w-1/2">
              <div className="font-bold uppercase text-xs">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
              <div className="font-semibold text-xs underline">Độc lập - Tự do - Hạnh phúc</div>
            </div>
          </div>
          <div className="text-center my-4">
            {reportMode === 'monthly_periodic' && selectedMonthGroup ? (
              <>
                <h1 className="font-bold uppercase text-base">
                  BIÊN BẢN TỔNG HỢP KẾT QUẢ KIỂM TRA THỂ LỰC ĐỊNH KỲ {selectedMonthGroup.monthLabel.toUpperCase()}
                </h1>
                <p className="text-xs mt-1">
                  Gồm {selectedMonthGroup.rounds.length} lần kiểm tra định kỳ trong tháng:{' '}
                  {selectedMonthGroup.rounds.map((r) => `${r.shortLabel} (${r.dateVi})`).join(', ')}
                </p>
              </>
            ) : (
              selectedSession && (
                <>
                  <h1 className="font-bold uppercase text-base">
                    BIÊN BẢN TỔNG HỢP KẾT QUẢ KIỂM TRA THỂ LỰC QUÂN NHÂN
                  </h1>
                  <p className="text-xs mt-1">
                    Đợt kiểm tra: {selectedSession.title}
                    {periodicOrdinals.get(selectedSession.id)
                      ? ` (${periodicOrdinals.get(selectedSession.id)?.fullLabel})`
                      : ''}{' '}
                    — Ngày {formatDateVi(selectedSession.date)} — Địa điểm:{' '}
                    {selectedSession.location || 'Thao trường đơn vị'}
                  </p>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* Printable Report Table */}
      <div className="bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
        <div className="no-print px-6 py-4 border-b border-[#DDD0B1] flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#3A1B12]">
              {reportMode === 'monthly_periodic' && selectedMonthGroup
                ? `Bảng tổng hợp kết quả định kỳ ${selectedMonthGroup.monthLabel}`
                : 'Bảng tổng hợp kết quả chi tiết'}
            </h3>
            <p className="text-xs text-[#6B4E3D]">
              {reportMode === 'monthly_periodic'
                ? selectedMonthGroup
                  ? `Bao gồm đầy đủ ${selectedMonthGroup.rounds.length} lần kiểm tra trong ${selectedMonthGroup.monthLabel}`
                  : 'Chưa có đợt kiểm tra định kỳ nào'
                : selectedSession
                  ? `${selectedSession.title} · ${formatDateVi(selectedSession.date)}`
                  : 'Chưa chọn đợt'}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#6B4E3D]">
            {reportSoldiers.length} quân nhân
          </span>
        </div>

        <div className="overflow-x-auto">
          {reportMode === 'monthly_periodic' ? (
            selectedMonthGroup ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#7C1D1B] text-white text-xs font-semibold">
                    <th rowSpan={2} className="py-2.5 px-3 text-center border-r border-white/20">
                      STT
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-white/20 whitespace-nowrap">
                      Mã QN
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-white/20 min-w-[150px]">
                      Họ và tên
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-white/20 whitespace-nowrap">
                      Quân hàm
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border-r border-white/20 min-w-[130px]">
                      Đơn vị
                    </th>
                    {selectedMonthGroup.rounds.map((r, rIdx) => (
                      <th
                        key={r.session.id}
                        colSpan={monthlyExercises.length + 1}
                        className={`py-2 px-3 text-center border-r border-white/25 whitespace-nowrap ${
                          rIdx % 2 === 0 ? 'bg-[#5B1312]' : 'bg-[#7C1D1B]'
                        }`}
                      >
                        {r.shortLabel} ({r.dateVi})
                      </th>
                    ))}
                    <th rowSpan={2} className="py-2.5 px-3 text-center whitespace-nowrap">
                      Tổng kết tháng
                    </th>
                  </tr>
                  <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-[11px] font-semibold text-[#6B4E3D]">
                    {selectedMonthGroup.rounds.map((r, rIdx) => (
                      <React.Fragment key={r.session.id}>
                        {monthlyExercises.map((ex) => (
                          <th
                            key={`${r.session.id}-${ex.id}`}
                            className={`py-2 px-2.5 text-right whitespace-nowrap border-r border-[#E6DAC0] ${
                              rIdx % 2 === 1 ? 'bg-[#EDE2C6]' : ''
                            }`}
                          >
                            {ex.name}
                          </th>
                        ))}
                        <th
                          className={`py-2 px-2.5 text-center whitespace-nowrap text-[#7C1D1B] border-r border-[#C9B37E] ${
                            rIdx % 2 === 1 ? 'bg-[#EDE2C6]' : ''
                          }`}
                        >
                          XL {r.shortLabel}
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE4CE] text-xs">
                  {monthlyRows.map(({soldier, perRound, latestGraded}, idx) => (
                    <tr key={soldier.id} className="hover:bg-[#FBF7EC]">
                      <td className="py-2 px-3 text-center font-mono tabular-nums text-[#6B4E3D]">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#6B4E3D] whitespace-nowrap">
                        {soldier.code}
                      </td>
                      <td className="py-2 px-3 font-medium text-[#3A1B12] whitespace-nowrap">
                        {soldier.fullName}
                      </td>
                      <td className="py-2 px-3 text-[#6B4E3D] whitespace-nowrap">{soldier.rank}</td>
                      <td className="py-2 px-3 text-[#6B4E3D] whitespace-nowrap">
                        {unitMap.get(soldier.companyId)}
                        {soldier.platoonId ? ` / ${unitMap.get(soldier.platoonId)}` : ''}
                      </td>
                      {perRound.map(({round, byEx, overall}, rIdx) => (
                        <React.Fragment key={round.session.id}>
                          {monthlyExercises.map((ex) => {
                            const r = byEx.get(ex.id);
                            return (
                              <td
                                key={`${round.session.id}-${ex.id}`}
                                className={`py-2 px-2.5 text-right font-mono tabular-nums text-[#3A1B12] border-r border-[#F0E6CE] whitespace-nowrap ${
                                  rIdx % 2 === 1 ? 'bg-[#FFFBF0]' : ''
                                }`}
                              >
                                {!r ? '—' : r.isExempt ? 'Miễn' : r.displayValue || '—'}
                              </td>
                            );
                          })}
                          <td
                            className={`py-2 px-2.5 text-center border-r border-[#DDD0B1] whitespace-nowrap ${
                              rIdx % 2 === 1 ? 'bg-[#FFFBF0]' : ''
                            } ${GRADE_STYLE[overall.grade]}`}
                          >
                            {GRADE_LABELS[overall.grade]}
                          </td>
                        </React.Fragment>
                      ))}
                      <td className={`py-2 px-3 text-center whitespace-nowrap ${GRADE_STYLE[latestGraded]}`}>
                        {GRADE_LABELS[latestGraded]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-10 text-center text-sm text-[#6B4E3D]">
                Chưa có đợt kiểm tra định kỳ nào để tổng hợp theo tháng.
              </div>
            )
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-xs font-semibold text-[#6B4E3D]">
                  <th className="py-2.5 px-3 text-center">STT</th>
                  <th className="py-2.5 px-3">Mã QN</th>
                  <th className="py-2.5 px-3">Họ và tên</th>
                  <th className="py-2.5 px-3">Quân hàm</th>
                  <th className="py-2.5 px-3">Đơn vị</th>
                  <th className="py-2.5 px-3 text-center">Ngày sinh</th>
                  {mandatoryExercises.map((ex) => (
                    <th key={ex.id} className="py-2.5 px-3 text-right">
                      {ex.name}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-center">Xếp loại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE4CE] text-xs">
                {sessionRows.map(({soldier, byEx, overall}, idx) => (
                  <tr key={soldier.id} className="hover:bg-[#FBF7EC]">
                    <td className="py-2 px-3 text-center font-mono tabular-nums text-[#6B4E3D]">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-[#6B4E3D]">{soldier.code}</td>
                    <td className="py-2 px-3 font-medium text-[#3A1B12]">{soldier.fullName}</td>
                    <td className="py-2 px-3 text-[#6B4E3D]">{soldier.rank}</td>
                    <td className="py-2 px-3 text-[#6B4E3D]">
                      {unitMap.get(soldier.companyId)}
                      {soldier.platoonId ? ` / ${unitMap.get(soldier.platoonId)}` : ''}
                    </td>
                    <td className="py-2 px-3 text-center font-mono tabular-nums text-[#6B4E3D]">
                      {formatBirthDate(soldier.birthDate, soldier.birthYear)}
                    </td>
                    {mandatoryExercises.map((ex) => {
                      const r = byEx.get(ex.id);
                      return (
                        <td key={ex.id} className="py-2 px-3 text-right font-mono tabular-nums text-[#3A1B12]">
                          {r ? (r.isExempt ? 'Miễn' : r.displayValue || '—') : '—'}
                        </td>
                      );
                    })}
                    <td className={`py-2 px-3 text-center ${GRADE_STYLE[overall.grade]}`}>
                      {GRADE_LABELS[overall.grade]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Print Signature Footer */}
      <div className="print-only mt-8">
        <div className="grid grid-cols-2 text-center text-xs">
          <div>
            <div className="font-bold uppercase">NGƯỜI LẬP BIỂU / CÁN BỘ HUẤN LUYỆN</div>
            <div className="italic mt-1">(Ký, ghi rõ họ tên)</div>
          </div>
          <div>
            <div className="font-bold uppercase">CHỈ HUY ĐƠN VỊ PHÊ DUYỆT</div>
            <div className="italic mt-1">(Ký tên, đóng dấu)</div>
          </div>
        </div>
      </div>
    </div>
  );
};

