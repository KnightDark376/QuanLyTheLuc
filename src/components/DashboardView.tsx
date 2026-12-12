import React, {useMemo, useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {ArrowRight, Calendar, ClipboardEdit, HeartPulse, Users} from 'lucide-react';
import {
  GRADE_LABELS,
  HEALTH_CATEGORY_LABELS,
  evaluateOverallSoldierGrade,
} from '../shared/scoring.ts';
import type {
  BootstrapSnapshot,
  GradeLevel,
  Soldier,
} from '../shared/types.ts';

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

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    scoredSessions[0]?.id || data.sessions[0]?.id || ''
  );

  const activeSession = useMemo(
    () => data.sessions.find((s) => s.id === selectedSessionId) || scoredSessions[0] || data.sessions[0],
    [data.sessions, scoredSessions, selectedSessionId]
  );

  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);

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

    const soldierEvaluations: Array<{soldier: Soldier; grade: GradeLevel; avgScore: number}> = [];

    for (const s of data.soldiers) {
      const ev = evaluateOverallSoldierGrade(s, bySoldier.get(s.id) || [], data.exercises);
      gradeCounts[ev.grade]++;
      soldierEvaluations.push({soldier: s, grade: ev.grade, avgScore: ev.avgScore});
    }

    const testedCount =
      gradeCounts.gioi + gradeCounts.kha + gradeCounts.dat + gradeCounts.khong_dat;
    const passedCount = gradeCounts.gioi + gradeCounts.kha + gradeCounts.dat;
    const goodCount = gradeCounts.gioi + gradeCounts.kha;

    const passRate = testedCount > 0 ? Math.round((passedCount / testedCount) * 1000) / 10 : 0;
    const goodRate = testedCount > 0 ? Math.round((goodCount / testedCount) * 1000) / 10 : 0;

    // Company comparison chart data
    const companyChart = companies.map((comp) => {
      const compEvals = soldierEvaluations.filter((e) => e.soldier.companyId === comp.id);
      const gioi = compEvals.filter((e) => e.grade === 'gioi').length;
      const kha = compEvals.filter((e) => e.grade === 'kha').length;
      const dat = compEvals.filter((e) => e.grade === 'dat').length;
      const khongDat = compEvals.filter((e) => e.grade === 'khong_dat').length;
      const tested = gioi + kha + dat + khongDat;
      return {
        name: comp.code,
        fullName: comp.name,
        Giỏi: gioi,
        Khá: kha,
        Đạt: dat,
        'Chưa đạt': khongDat,
        passRate: tested > 0 ? Math.round(((gioi + kha + dat) / tested) * 100) : 0,
      };
    });

    const attentionList = soldierEvaluations
      .filter(
        (e) =>
          e.grade === 'khong_dat' ||
          e.soldier.healthCategory === 'tam_mien' ||
          e.soldier.exemptExerciseIds.length > 0
      )
      .slice(0, 8);

    return {
      totalSoldiers: data.soldiers.length,
      testedCount,
      passedCount,
      gradeCounts,
      passRate,
      goodRate,
      meetsUnitStandard: testedCount > 0 && passRate >= data.settings.passRateTarget,
      companyChart,
      attentionList,
    };
  }, [activeSession, companies, data.exercises, data.results, data.settings.passRateTarget, data.soldiers]);

  const upcomingSessions = useMemo(
    () => data.sessions.filter((s) => s.status !== 'completed').slice(0, 4),
    [data.sessions]
  );

  if (data.soldiers.length === 0) {
    return (
      <div className="bg-white border border-[#DFE4DC] rounded-lg p-10 text-center max-w-2xl mx-auto mt-8">
        <Users className="w-10 h-10 text-[#2D5234] mx-auto" />
        <h2 className="mt-4 font-display text-lg font-bold text-[#172119]">
          Chưa có dữ liệu quân nhân trong đơn vị
        </h2>
        <p className="mt-2 text-sm text-[#556358]">
          Bắt đầu bằng cách tạo cơ cấu Đại đội/Trung đội và thêm hồ sơ quân nhân, hoặc nạp dữ liệu mẫu trong phần Quản trị LAN.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          {canEdit && (
            <button
              onClick={() => onNavigate('roster')}
              className="px-4 py-2 bg-[#2D5234] hover:bg-[#224028] text-white text-sm font-medium rounded transition-colors cursor-pointer"
            >
              Thêm quân nhân đầu tiên
            </button>
          )}
          <button
            onClick={() => onNavigate('settings')}
            className="px-4 py-2 bg-white border border-[#DFE4DC] hover:bg-[#F0F2ED] text-[#172119] text-sm font-medium rounded transition-colors cursor-pointer"
          >
            Mở Quản trị & Dữ liệu mẫu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Session Selector Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#DFE4DC]">
        <div>
          <h2 className="font-display text-xl font-bold text-[#172119]">
            Báo cáo chỉ huy toàn đơn vị
          </h2>
          <p className="text-xs text-[#556358] mt-0.5">
            {data.settings.parentUnitName} · {data.settings.unitName} · Chỉ tiêu đạt chuẩn ≥ {data.settings.passRateTarget}%
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="dash-session" className="text-xs text-[#556358] whitespace-nowrap">
            Đợt kiểm tra:
          </label>
          <select
            id="dash-session"
            value={activeSession?.id || ''}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            className="px-3 py-1.5 text-sm bg-white border border-[#DFE4DC] rounded text-[#172119] focus:outline-none focus:border-[#2D5234]"
          >
            {data.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.date})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DFE4DC] rounded-lg p-5">
          <p className="text-xs text-[#556358]">Quân số biên chế hiện tại</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono tabular-nums text-3xl font-semibold text-[#172119]">
              {metrics.totalSoldiers}
            </span>
            <span className="text-xs text-[#556358]">
              {companies.length} Đại đội
            </span>
          </div>
          <p className="mt-2 text-xs text-[#556358] tabular-nums">
            Đã chấm điểm: {metrics.testedCount} · Miễn: {metrics.gradeCounts.mien}
          </p>
        </div>

        <div className="bg-white border border-[#DFE4DC] rounded-lg p-5">
          <p className="text-xs text-[#556358]">Tỷ lệ Đạt yêu cầu</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span
              className={`font-mono tabular-nums text-3xl font-semibold ${
                metrics.meetsUnitStandard ? 'text-[#1F6B3B]' : 'text-[#B91C1C]'
              }`}
            >
              {metrics.passRate.toFixed(1)}%
            </span>
            <span
              className={`text-xs font-medium ${
                metrics.meetsUnitStandard ? 'text-[#1F6B3B]' : 'text-[#B91C1C]'
              }`}
            >
              {metrics.testedCount === 0
                ? 'Chưa có điểm'
                : metrics.meetsUnitStandard
                  ? 'Đạt chuẩn đơn vị'
                  : 'Dưới chỉ tiêu'}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#556358] tabular-nums">
            {metrics.passedCount}/{metrics.testedCount} quân nhân đạt · Mốc {data.settings.passRateTarget}%
          </p>
        </div>

        <div className="bg-white border border-[#DFE4DC] rounded-lg p-5">
          <p className="text-xs text-[#556358]">Tỷ lệ Khá – Giỏi</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono tabular-nums text-3xl font-semibold text-[#172119]">
              {metrics.goodRate.toFixed(1)}%
            </span>
            <span className="text-xs font-medium text-[#A67C1E] tabular-nums">
              {metrics.gradeCounts.gioi} Giỏi
            </span>
          </div>
          <p className="mt-2 text-xs text-[#556358] tabular-nums">
            Khá: {metrics.gradeCounts.kha} · Đạt: {metrics.gradeCounts.dat} · Chưa đạt: {metrics.gradeCounts.khong_dat}
          </p>
        </div>

        <div className="bg-white border border-[#DFE4DC] rounded-lg p-5">
          <p className="text-xs text-[#556358]">Sức khỏe & Miễn giảm</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono tabular-nums text-3xl font-semibold text-[#172119]">
              {data.soldiers.filter((s) => s.healthCategory === 'tam_mien' || s.exemptExerciseIds.length > 0).length}
            </span>
            <span className="text-xs text-[#9A6700]">Đang theo dõi</span>
          </div>
          <p className="mt-2 text-xs text-[#556358] tabular-nums">
            Loại 1: {data.soldiers.filter((s) => s.healthCategory === 'loai_1').length} · Loại 2/3:{' '}
            {data.soldiers.filter((s) => s.healthCategory === 'loai_2' || s.healthCategory === 'loai_3').length}
          </p>
        </div>
      </div>

      {/* Main 2-Column Analytical Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Stacked Comparison Chart by Company */}
        <div className="lg:col-span-7 bg-white border border-[#DFE4DC] rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#172119]">
                So sánh kết quả theo Đại đội
              </h3>
              <p className="text-xs text-[#556358]">
                Phân bố xếp loại Giỏi / Khá / Đạt / Chưa đạt trong đợt kiểm tra đang chọn
              </p>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-[#2D5234] hover:underline flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              Xem phân tích sâu
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.companyChart} margin={{top: 10, right: 16, left: -12, bottom: 0}}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8ECE5" vertical={false} />
                <XAxis dataKey="name" tick={{fontSize: 12, fill: '#556358'}} axisLine={{stroke: '#DFE4DC'}} />
                <YAxis allowDecimals={false} tick={{fontSize: 12, fill: '#556358'}} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DFE4DC',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{fontSize: '12px', paddingTop: '8px'}} />
                <Bar dataKey="Giỏi" stackId="a" fill="#2D5234" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Khá" stackId="a" fill="#3B7A9E" />
                <Bar dataKey="Đạt" stackId="a" fill="#C6942D" />
                <Bar dataKey="Chưa đạt" stackId="a" fill="#C9413B" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Upcoming Schedule & Quick Actions */}
        <div className="lg:col-span-5 bg-white border border-[#DFE4DC] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-[#172119]">
                Lịch kiểm tra hiện hành & sắp tới
              </h3>
              <button
                onClick={() => onNavigate('schedule')}
                className="text-xs font-medium text-[#2D5234] hover:underline whitespace-nowrap cursor-pointer"
              >
                Quản lý lịch
              </button>
            </div>

            {upcomingSessions.length === 0 ? (
              <p className="text-sm text-[#556358] py-8 text-center">
                Chưa có đợt kiểm tra nào được lên lịch sắp tới.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF1EC]">
                {upcomingSessions.map((ses) => (
                  <div key={ses.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#172119] truncate">{ses.title}</p>
                      <p className="text-xs text-[#556358] mt-0.5">
                        <span className="font-mono tabular-nums">{ses.date}</span>
                        {ses.location ? ` · ${ses.location}` : ''}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                        ses.status === 'active' ? 'text-[#1F6B3B]' : 'text-[#9A6700]'
                      }`}
                    >
                      {ses.status === 'active' ? 'Đang kiểm tra' : 'Sắp diễn ra'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-[#EEF1EC] grid grid-cols-2 gap-3">
            {canEdit && (
              <button
                onClick={() => onNavigate('scoring')}
                className="flex items-center justify-center gap-2 py-2 px-3 bg-[#2D5234] hover:bg-[#224028] text-white text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
              >
                <ClipboardEdit className="w-3.5 h-3.5" />
                Nhập điểm nhanh
              </button>
            )}
            <button
              onClick={() => onNavigate('health')}
              className="flex items-center justify-center gap-2 py-2 px-3 bg-white border border-[#DFE4DC] hover:bg-[#F0F2ED] text-[#172119] text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
            >
              <HeartPulse className="w-3.5 h-3.5" />
              Sổ sức khỏe
            </button>
            {!canEdit && (
              <button
                onClick={() => onNavigate('schedule')}
                className="flex items-center justify-center gap-2 py-2 px-3 bg-white border border-[#DFE4DC] hover:bg-[#F0F2ED] text-[#172119] text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                Xem lịch thi
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Attention Table: Needs Coaching or Health Follow-up */}
      <div className="bg-white border border-[#DFE4DC] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DFE4DC] flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#172119]">
              Quân nhân cần chú ý (Chưa đạt hoặc theo dõi sức khỏe)
            </h3>
            <p className="text-xs text-[#556358]">
              Bấm vào từng quân nhân để xem lịch sử kiểm tra và ghi chú y tế
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#556358]">
            {metrics.attentionList.length} trường hợp
          </span>
        </div>

        {metrics.attentionList.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#556358]">
            Toàn đơn vị hiện không có quân nhân chưa đạt hoặc tạm miễn kiểm tra trong đợt này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F7F4] border-b border-[#DFE4DC] text-xs font-semibold text-[#556358]">
                  <th className="py-2.5 px-4">Mã QN</th>
                  <th className="py-2.5 px-4">Họ và tên</th>
                  <th className="py-2.5 px-4">Đơn vị</th>
                  <th className="py-2.5 px-4">Sức khỏe</th>
                  <th className="py-2.5 px-4">Xếp loại đợt này</th>
                  <th className="py-2.5 px-4">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1EC] text-sm">
                {metrics.attentionList.map(({soldier, grade}) => (
                  <tr
                    key={soldier.id}
                    onClick={() => onSelectSoldier(soldier)}
                    className="hover:bg-[#F6F7F4] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-[#556358]">
                      {soldier.code}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-medium text-[#172119]">{soldier.fullName}</span>
                      <span className="text-xs text-[#556358] ml-2">· {soldier.rank}</span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#556358]">
                      {unitMap.get(soldier.companyId) || '—'}
                      {soldier.platoonId ? ` / ${unitMap.get(soldier.platoonId)}` : ''}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <span
                        className={
                          soldier.healthCategory === 'tam_mien'
                            ? 'text-[#B91C1C] font-medium'
                            : 'text-[#9A6700] font-medium'
                        }
                      >
                        {HEALTH_CATEGORY_LABELS[soldier.healthCategory]}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-xs font-semibold">
                      <span
                        className={
                          grade === 'khong_dat'
                            ? 'text-[#B91C1C]'
                            : grade === 'mien'
                              ? 'text-[#9A6700]'
                              : 'text-[#1F6B3B]'
                        }
                      >
                        {GRADE_LABELS[grade]}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#556358] max-w-xs truncate">
                      {soldier.healthNote || 'Cần tăng cường huấn luyện bổ trợ'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
