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
import {Download, Printer, Trophy} from 'lucide-react';
import {exportSessionToExcel} from '../lib/exportExcel.ts';
import {
  AGE_GROUP_LABELS,
  GRADE_LABELS,
  evaluateOverallSoldierGrade,
  getAgeGroup,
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
  mien: 'text-[#556358]',
  chua_nhap: 'text-[#869288]',
};

export const AnalyticsReportsView: React.FC<AnalyticsReportsViewProps> = ({data, onToast}) => {
  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);

  const [sessionId, setSessionId] = useState<string>(
    data.sessions.find((s) => s.status === 'active' || s.status === 'completed')?.id ||
      data.sessions[0]?.id ||
      ''
  );
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [exporting, setExporting] = useState(false);

  const selectedSession = useMemo(
    () => data.sessions.find((s) => s.id === sessionId) || data.sessions[0],
    [data.sessions, sessionId]
  );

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
        return {
          name: ses.date.slice(0, 7),
          title: ses.title,
          tested,
          'Tỷ lệ Đạt (%)': tested > 0 ? Math.round((passed / tested) * 1000) / 10 : 0,
          'Khá – Giỏi (%)': tested > 0 ? Math.round((good / tested) * 1000) / 10 : 0,
        };
      })
      .filter((d) => d.tested > 0);
  }, [data.exercises, data.results, data.sessions, reportSoldiers]);

  // Report rows + leaderboard for selected session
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
      // Composite ranking score for tie-breaking among Giỏi soldiers
      const rankIndex = overall.avgScore * 100 + xadon * 2 - run100 - run3000 / 120;
      return {soldier, byEx, overall, rankIndex};
    });
  }, [data.exercises, data.results, reportSoldiers, selectedSession]);

  const leaderboard = useMemo(() => {
    return [...sessionRows]
      .filter((r) => r.overall.grade === 'gioi' || r.overall.grade === 'kha')
      .sort((a, b) => b.rankIndex - a.rankIndex)
      .slice(0, 8);
  }, [sessionRows]);

  const handleExportExcel = async () => {
    if (!selectedSession) return;
    setExporting(true);
    try {
      await exportSessionToExcel({
        settings: data.settings,
        session: selectedSession,
        soldiers: reportSoldiers,
        units: data.units,
        exercises: mandatoryExercises,
        results: data.results,
      });
      onToast('Đã xuất tệp Excel (.xlsx) thành công');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Xuất Excel thất bại');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls Bar (hidden when printing) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#172119]">
            Phân tích tiến bộ, Xếp hạng & Xuất báo cáo
          </h2>
          <p className="text-xs text-[#556358] mt-0.5">
            Theo dõi xu hướng toàn đơn vị, xuất bảng tính Excel và in biên bản chuẩn biểu mẫu
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            className="px-3 py-1.5 text-sm bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
          >
            {data.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.date})
              </option>
            ))}
          </select>

          <select
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="px-3 py-1.5 text-sm bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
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
            disabled={!selectedSession || exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#2D5234] hover:bg-[#224028] disabled:opacity-50 text-white text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Đang xuất...' : 'Xuất Excel'}
          </button>

          <button
            onClick={() => window.print()}
            disabled={!selectedSession}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-[#DFE4DC] hover:bg-[#F0F2ED] text-[#172119] text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            In biên bản
          </button>
        </div>
      </div>

      {/* Charts + Leaderboard (hidden on print so printed output is a clean military report sheet) */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#DFE4DC] rounded-lg p-6">
          <h3 className="font-display text-base font-bold text-[#172119]">
            Xu hướng tiến bộ qua các đợt kiểm tra
          </h3>
          <p className="text-xs text-[#556358] mb-4">
            Biến động Tỷ lệ Đạt yêu cầu và Tỷ lệ Khá – Giỏi (%) theo thời gian
          </p>
          {trendData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-[#556358]">
              Chưa đủ dữ liệu điểm qua các đợt kiểm tra để vẽ biểu đồ xu hướng.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{top: 8, right: 20, left: -10, bottom: 0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8ECE5" vertical={false} />
                  <XAxis dataKey="name" tick={{fontSize: 12, fill: '#556358'}} />
                  <YAxis domain={[0, 100]} unit="%" tick={{fontSize: 12, fill: '#556358'}} />
                  <Tooltip contentStyle={{fontSize: '12px', borderRadius: '6px'}} />
                  <Legend wrapperStyle={{fontSize: '12px'}} />
                  <Line
                    type="monotone"
                    dataKey="Tỷ lệ Đạt (%)"
                    stroke="#2D5234"
                    strokeWidth={2.5}
                    dot={{r: 4}}
                  />
                  <Line
                    type="monotone"
                    dataKey="Khá – Giỏi (%)"
                    stroke="#A67C1E"
                    strokeWidth={2}
                    dot={{r: 4}}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Top Performers Leaderboard */}
        <div className="lg:col-span-5 bg-white border border-[#DFE4DC] rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#172119]">
                Quân nhân tiêu biểu đợt này
              </h3>
              <p className="text-xs text-[#556358]">
                Xếp hạng theo điểm trung bình và thành tích vượt chuẩn
              </p>
            </div>
            <Trophy className="w-4 h-4 text-[#A67C1E]" />
          </div>

          {leaderboard.length === 0 ? (
            <p className="text-sm text-[#556358] py-10 text-center">
              Chưa có quân nhân đạt xếp loại Khá/Giỏi trong đợt này.
            </p>
          ) : (
            <div className="divide-y divide-[#EEF1EC]">
              {leaderboard.map((row, idx) => (
                <div key={row.soldier.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#556358] w-5 text-right">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#172119] truncate">
                        {row.soldier.rank} {row.soldier.fullName}
                      </p>
                      <p className="text-xs text-[#556358] truncate">
                        {unitMap.get(row.soldier.companyId)} · 100m:{' '}
                        <span className="font-mono">{row.byEx.get('ex_100m')?.displayValue || '—'}</span> · Xà:{' '}
                        <span className="font-mono">{row.byEx.get('ex_xadon')?.displayValue || '—'}</span>
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs whitespace-nowrap ${GRADE_STYLE[row.overall.grade]}`}>
                    {GRADE_LABELS[row.overall.grade]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Official Military Print Header (Visible only in @media print) */}
      {selectedSession && (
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
            <h1 className="font-bold uppercase text-base">
              BIÊN BẢN TỔNG HỢP KẾT QUẢ KIỂM TRA THỂ LỰC QUÂN NHÂN
            </h1>
            <p className="text-xs mt-1">
              Đợt kiểm tra: {selectedSession.title} — Ngày {selectedSession.date} — Địa điểm:{' '}
              {selectedSession.location || 'Thao trường đơn vị'}
            </p>
          </div>
        </div>
      )}

      {/* Printable Report Table */}
      <div className="bg-white border border-[#DFE4DC] rounded-lg overflow-hidden">
        <div className="no-print px-6 py-4 border-b border-[#DFE4DC] flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#172119]">
              Bảng tổng hợp kết quả chi tiết
            </h3>
            <p className="text-xs text-[#556358]">
              {selectedSession ? `${selectedSession.title} · ${selectedSession.date}` : 'Chưa chọn đợt'}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#556358]">
            {sessionRows.length} quân nhân
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F6F7F4] border-b border-[#DFE4DC] text-xs font-semibold text-[#556358]">
                <th className="py-2.5 px-3 text-center">STT</th>
                <th className="py-2.5 px-3">Mã QN</th>
                <th className="py-2.5 px-3">Họ và tên</th>
                <th className="py-2.5 px-3">Quân hàm</th>
                <th className="py-2.5 px-3">Đơn vị</th>
                <th className="py-2.5 px-3">Nhóm tuổi</th>
                {mandatoryExercises.map((ex) => (
                  <th key={ex.id} className="py-2.5 px-3 text-right">
                    {ex.name}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-center">Xếp loại</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1EC] text-xs">
              {sessionRows.map(({soldier, byEx, overall}, idx) => (
                <tr key={soldier.id} className="hover:bg-[#FAFBF9]">
                  <td className="py-2 px-3 text-center font-mono tabular-nums text-[#556358]">
                    {idx + 1}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums text-[#556358]">{soldier.code}</td>
                  <td className="py-2 px-3 font-medium text-[#172119]">{soldier.fullName}</td>
                  <td className="py-2 px-3 text-[#556358]">{soldier.rank}</td>
                  <td className="py-2 px-3 text-[#556358]">
                    {unitMap.get(soldier.companyId)}
                    {soldier.platoonId ? ` / ${unitMap.get(soldier.platoonId)}` : ''}
                  </td>
                  <td className="py-2 px-3 text-[#556358]">
                    {AGE_GROUP_LABELS[getAgeGroup(soldier.birthYear)].replace('Nhóm ', 'N')}
                  </td>
                  {mandatoryExercises.map((ex) => {
                    const r = byEx.get(ex.id);
                    return (
                      <td key={ex.id} className="py-2 px-3 text-right font-mono tabular-nums text-[#172119]">
                        {r ? r.displayValue || '—' : '—'}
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
