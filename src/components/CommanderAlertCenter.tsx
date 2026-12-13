import React, {useMemo, useState} from 'react';
import {AlertCircle, HeartPulse, RotateCcw, TrendingDown} from 'lucide-react';
import {
  GRADE_LABELS,
  HEALTH_CATEGORY_LABELS,
  analyzeSoldierProgression,
  evaluateOverallSoldierGrade,
  formatDateVi,
} from '../shared/scoring.ts';
import type {
  BootstrapSnapshot,
  GradeLevel,
  Soldier,
  TestSession,
} from '../shared/types.ts';

interface CommanderAlertCenterProps {
  data: BootstrapSnapshot;
  activeSession: TestSession | undefined;
  onSelectSoldier: (soldier: Soldier) => void;
}

const GRADE_RANK: Record<GradeLevel, number> = {
  gioi: 4,
  kha: 3,
  dat: 2,
  khong_dat: 1,
  mien: 0,
  chua_nhap: 0,
};

type AlertTab = 'regression' | 'retest' | 'health';

export const CommanderAlertCenter: React.FC<CommanderAlertCenterProps> = ({
  data,
  activeSession,
  onSelectSoldier,
}) => {
  const [tab, setTab] = useState<AlertTab>('regression');

  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);
  const exerciseMap = useMemo(
    () => new Map(data.exercises.map((e) => [e.id, e])),
    [data.exercises]
  );

  const alerts = useMemo(() => {
    const chronological = [...data.sessions]
      .filter((s) => s.status === 'active' || s.status === 'completed')
      .sort((a, b) => a.date.localeCompare(b.date));

    const currentIdx = activeSession
      ? chronological.findIndex((s) => s.id === activeSession.id)
      : chronological.length - 1;
    const prevSession = currentIdx > 0 ? chronological[currentIdx - 1] : undefined;

    const currentResultsBySoldier = new Map<string, typeof data.results>();
    const prevResultsBySoldier = new Map<string, typeof data.results>();

    for (const r of data.results) {
      if (activeSession && r.sessionId === activeSession.id) {
        const list = currentResultsBySoldier.get(r.soldierId) || [];
        list.push(r);
        currentResultsBySoldier.set(r.soldierId, list);
      }
      if (prevSession && r.sessionId === prevSession.id) {
        const list = prevResultsBySoldier.get(r.soldierId) || [];
        list.push(r);
        prevResultsBySoldier.set(r.soldierId, list);
      }
    }

    const regressions: Array<{
      soldier: Soldier;
      prevGrade: GradeLevel | null;
      currGrade: GradeLevel;
      declinedExercises: string[];
      severity: number;
    }> = [];

    const retests: Array<{
      soldier: Soldier;
      failedExercises: Array<{name: string; display: string}>;
    }> = [];

    for (const s of data.soldiers) {
      const currRes = currentResultsBySoldier.get(s.id) || [];
      const currEval = evaluateOverallSoldierGrade(s, currRes, data.exercises);

      const failedExercises = currRes
        .filter((r) => !r.isExempt && r.grade === 'khong_dat')
        .map((r) => ({
          name: exerciseMap.get(r.exerciseId)?.name || r.exerciseId,
          display: r.displayValue || '—',
        }));

      if (currEval.grade === 'khong_dat' || failedExercises.length > 0) {
        retests.push({soldier: s, failedExercises});
      }

      const prevRes = prevResultsBySoldier.get(s.id) || [];
      const prevEval = prevSession
        ? evaluateOverallSoldierGrade(s, prevRes, data.exercises)
        : null;

      const droppedGrade =
        prevEval &&
        GRADE_RANK[prevEval.grade] > 0 &&
        GRADE_RANK[currEval.grade] > 0 &&
        GRADE_RANK[currEval.grade] < GRADE_RANK[prevEval.grade];

      const prog = analyzeSoldierProgression(s, data.sessions, data.results, data.exercises);
      const declinedExercises = prog.exerciseProgressions
        .filter((p) => p.points.length >= 2 && p.trend === 'declined')
        .map((p) => `${p.exercise.name} (${p.deltaLabel})`);

      if (droppedGrade || prog.overallTrend === 'declined') {
        regressions.push({
          soldier: s,
          prevGrade: droppedGrade && prevEval ? prevEval.grade : null,
          currGrade: currEval.grade,
          declinedExercises,
          severity:
            (droppedGrade ? 10 : 0) +
            (currEval.grade === 'khong_dat' ? 5 : 0) +
            declinedExercises.length,
        });
      }
    }

    regressions.sort((a, b) => b.severity - a.severity);
    retests.sort((a, b) => b.failedExercises.length - a.failedExercises.length);

    // Health & Recovery Reminders
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();

    const latestHealthLogBySoldier = new Map<string, (typeof data.healthLogs)[number]>();
    for (const log of [...data.healthLogs].sort((a, b) =>
      b.recordedDate.localeCompare(a.recordedDate)
    )) {
      if (!latestHealthLogBySoldier.has(log.soldierId)) {
        latestHealthLogBySoldier.set(log.soldierId, log);
      }
    }

    const healthReminders: Array<{
      soldier: Soldier;
      statusText: string;
      urgency: 'overdue' | 'soon' | 'active';
      recoveryDate: string;
      detail: string;
    }> = [];

    for (const s of data.soldiers) {
      const log = latestHealthLogBySoldier.get(s.id);
      const recDate = log?.expectedRecoveryDate || '';
      let daysDiff: number | null = null;
      if (recDate && /^\d{4}-\d{2}-\d{2}$/.test(recDate)) {
        const recMs = new Date(`${recDate}T00:00:00Z`).getTime();
        daysDiff = Math.round((recMs - todayMs) / 86400000);
      }

      const isExemptOrLimited =
        s.healthCategory === 'tam_mien' || s.exemptExerciseIds.length > 0;

      if (isExemptOrLimited || (daysDiff !== null && daysDiff <= 7)) {
        let urgency: 'overdue' | 'soon' | 'active' = 'active';
        let statusText =
          s.healthCategory === 'tam_mien'
            ? 'Đang tạm miễn toàn bộ'
            : `Miễn ${s.exemptExerciseIds.length} nội dung`;

        if (daysDiff !== null && daysDiff < 0) {
          urgency = 'overdue';
          statusText = `Quá hạn dự kiến hồi phục ${Math.abs(daysDiff)} ngày — nhắc khám lại`;
        } else if (daysDiff !== null && daysDiff <= 7) {
          urgency = 'soon';
          statusText =
            daysDiff === 0
              ? 'Hết hạn tạm miễn hôm nay — cần đánh giá lại'
              : `Sắp hết hạn miễn trong ${daysDiff} ngày`;
        }

        const exemptNames = s.exemptExerciseIds
          .map((id) => exerciseMap.get(id)?.name)
          .filter(Boolean);
        const detail = [
          log?.conditionTitle || '',
          exemptNames.length > 0 ? `Miễn: ${exemptNames.join(', ')}` : '',
          s.healthNote || '',
        ]
          .filter(Boolean)
          .join(' · ');

        healthReminders.push({
          soldier: s,
          statusText,
          urgency,
          recoveryDate: recDate,
          detail: detail || HEALTH_CATEGORY_LABELS[s.healthCategory],
        });
      }
    }

    const urgencyOrder = {overdue: 0, soon: 1, active: 2};
    healthReminders.sort((a, b) => urgencyOrder[a.urgency] - urgencyOrder[b.urgency]);

    return {regressions, retests, healthReminders, prevSession};
  }, [activeSession, data.exercises, data.healthLogs, data.results, data.sessions, data.soldiers, exerciseMap]);

  return (
    <div className="bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
      <div className="px-5 sm:px-6 py-4 border-b border-[#DDD0B1] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#3A1B12]">
            Trung tâm cảnh báo tụt hạng & nhắc tái kiểm tra
          </h3>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Tự động đối chiếu đợt trước{alerts.prevSession ? ` (${alerts.prevSession.title})` : ''} và sổ sức khỏe. Bấm vào quân nhân để mở hồ sơ chi tiết và biểu đồ Radar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('regression')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
              tab === 'regression'
                ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                : 'bg-[#FBF6E8] text-[#4A2F24] border-[#DDD0B1] hover:bg-[#F4ECD8]'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            Tụt hạng ({alerts.regressions.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('retest')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
              tab === 'retest'
                ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                : 'bg-[#FBF6E8] text-[#4A2F24] border-[#DDD0B1] hover:bg-[#F4ECD8]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Cần tái kiểm tra ({alerts.retests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('health')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
              tab === 'health'
                ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                : 'bg-[#FBF6E8] text-[#4A2F24] border-[#DDD0B1] hover:bg-[#F4ECD8]'
            }`}
          >
            <HeartPulse className="w-3.5 h-3.5" />
            Hạn miễn y tế ({alerts.healthReminders.length})
          </button>
        </div>
      </div>

      {/* Tab 1: Regression */}
      {tab === 'regression' && (
        <>
          {alerts.regressions.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6B4E3D]">
              Không phát hiện quân nhân tụt hạng hoặc giảm phong độ so với đợt kiểm tra trước.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-xs font-semibold text-[#6B4E3D]">
                    <th className="py-2.5 px-4">Mã QN</th>
                    <th className="py-2.5 px-4">Họ và tên</th>
                    <th className="py-2.5 px-4">Đơn vị</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Biến động xếp loại</th>
                    <th className="py-2.5 px-4">Nội dung giảm thành tích</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE4CE] text-sm">
                  {alerts.regressions.slice(0, 15).map((item) => (
                    <tr
                      key={item.soldier.id}
                      onClick={() => onSelectSoldier(item.soldier)}
                      className="hover:bg-[#F4ECD8] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-[#6B4E3D] whitespace-nowrap">
                        {item.soldier.code}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="font-medium text-[#3A1B12]">{item.soldier.fullName}</span>
                        <span className="text-xs text-[#6B4E3D] ml-1.5">· {item.soldier.rank}</span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#6B4E3D] whitespace-nowrap">
                        {unitMap.get(item.soldier.companyId) || '—'}
                        {item.soldier.platoonId ? ` / ${unitMap.get(item.soldier.platoonId)}` : ''}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap text-[#B91C1C]">
                        {item.prevGrade
                          ? `${GRADE_LABELS[item.prevGrade]} → ${GRADE_LABELS[item.currGrade]}`
                          : `Giảm phong độ (${GRADE_LABELS[item.currGrade]})`}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#4A2F24]">
                        {item.declinedExercises.length > 0
                          ? item.declinedExercises.slice(0, 3).join(', ') +
                            (item.declinedExercises.length > 3
                              ? ` +${item.declinedExercises.length - 3} môn`
                              : '')
                          : 'Giảm kết quả tổng hợp so với đợt trước'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Tab 2: Re-test Needed */}
      {tab === 'retest' && (
        <>
          {alerts.retests.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6B4E3D]">
              Không có quân nhân chưa đạt cần tổ chức tái kiểm tra trong đợt này.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-xs font-semibold text-[#6B4E3D]">
                    <th className="py-2.5 px-4">Mã QN</th>
                    <th className="py-2.5 px-4">Họ và tên</th>
                    <th className="py-2.5 px-4">Đơn vị</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Số môn chưa đạt</th>
                    <th className="py-2.5 px-4">Nội dung cần kiểm tra lại</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE4CE] text-sm">
                  {alerts.retests.map((item) => (
                    <tr
                      key={item.soldier.id}
                      onClick={() => onSelectSoldier(item.soldier)}
                      className="hover:bg-[#F4ECD8] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-[#6B4E3D] whitespace-nowrap">
                        {item.soldier.code}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="font-medium text-[#3A1B12]">{item.soldier.fullName}</span>
                        <span className="text-xs text-[#6B4E3D] ml-1.5">· {item.soldier.rank}</span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#6B4E3D] whitespace-nowrap">
                        {unitMap.get(item.soldier.companyId) || '—'}
                        {item.soldier.platoonId ? ` / ${unitMap.get(item.soldier.platoonId)}` : ''}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-xs font-bold text-[#B91C1C] whitespace-nowrap">
                        {item.failedExercises.length} môn
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#B91C1C]">
                        {item.failedExercises.map((f) => `${f.name} (${f.display})`).join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Tab 3: Medical / Recovery Reminders */}
      {tab === 'health' && (
        <>
          {alerts.healthReminders.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6B4E3D]">
              Hiện không có quân nhân đang tạm miễn hoặc sắp hết hạn miễn kiểm tra y tế.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-xs font-semibold text-[#6B4E3D]">
                    <th className="py-2.5 px-4">Mã QN</th>
                    <th className="py-2.5 px-4">Họ và tên</th>
                    <th className="py-2.5 px-4">Đơn vị</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Hạn hồi phục</th>
                    <th className="py-2.5 px-4">Nhắc việc & Ghi chú y tế</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE4CE] text-sm">
                  {alerts.healthReminders.map((item) => (
                    <tr
                      key={item.soldier.id}
                      onClick={() => onSelectSoldier(item.soldier)}
                      className="hover:bg-[#F4ECD8] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-[#6B4E3D] whitespace-nowrap">
                        {item.soldier.code}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="font-medium text-[#3A1B12]">{item.soldier.fullName}</span>
                        <span className="text-xs text-[#6B4E3D] ml-1.5">· {item.soldier.rank}</span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#6B4E3D] whitespace-nowrap">
                        {unitMap.get(item.soldier.companyId) || '—'}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-xs whitespace-nowrap text-[#3A1B12]">
                        {item.recoveryDate ? formatDateVi(item.recoveryDate) : 'Chưa ấn định'}
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <div
                          className={`font-semibold flex items-center gap-1 ${
                            item.urgency === 'overdue'
                              ? 'text-[#B91C1C]'
                              : item.urgency === 'soon'
                                ? 'text-[#9A6700]'
                                : 'text-[#4A2F24]'
                          }`}
                        >
                          {item.urgency !== 'active' && (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{item.statusText}</span>
                        </div>
                        <div className="text-[#6B4E3D] mt-0.5">{item.detail}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};
