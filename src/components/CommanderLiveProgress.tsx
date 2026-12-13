import React, {useMemo} from 'react';
import {
  Activity,
  CheckCircle2,
  ClipboardEdit,
  Lock,
  Radio,
  Users,
} from 'lucide-react';
import type {
  BootstrapSnapshot,
  ConnectedClientInfo,
  TestSession,
} from '../shared/types.ts';

interface CommanderLiveProgressProps {
  data: BootstrapSnapshot;
  activeSession: TestSession | undefined;
  activeClients: ConnectedClientInfo[];
  wsConnected: boolean;
  canEdit: boolean;
  onNavigate: (tab: string) => void;
}

export const CommanderLiveProgress: React.FC<CommanderLiveProgressProps> = ({
  data,
  activeSession,
  activeClients,
  wsConnected,
  canEdit,
  onNavigate,
}) => {
  const companies = useMemo(
    () => data.units.filter((u) => u.type === 'company'),
    [data.units]
  );

  const progress = useMemo(() => {
    if (!activeSession) {
      return {
        totalTargetSoldiers: 0,
        anyScoredSoldiers: 0,
        fullyScoredSoldiers: 0,
        exemptAllSoldiers: 0,
        overallCompletionPct: 0,
        totalCells: 0,
        filledCells: 0,
        companyRows: [] as Array<{
          id: string;
          name: string;
          total: number;
          scoredSoldiers: number;
          pct: number;
          remaining: number;
        }>,
        stationRows: [] as Array<{
          id: string;
          name: string;
          category: string;
          done: number;
          total: number;
          missing: number;
          pct: number;
        }>,
      };
    }

    const scopeSoldiers =
      activeSession.unitScope && activeSession.unitScope !== 'all'
        ? data.soldiers.filter((s) => s.companyId === activeSession.unitScope)
        : data.soldiers;

    const sessionResults = data.results.filter((r) => r.sessionId === activeSession.id);
    const resultKeySet = new Set<string>();
    const soldierScoredCount = new Map<string, number>();

    for (const r of sessionResults) {
      if (r.rawValue !== null || r.isExempt) {
        resultKeySet.add(`${r.soldierId}::${r.exerciseId}`);
        soldierScoredCount.set(r.soldierId, (soldierScoredCount.get(r.soldierId) || 0) + 1);
      }
    }

    const exercises = data.exercises;
    let totalCells = 0;
    let filledCells = 0;
    let anyScoredSoldiers = 0;
    let fullyScoredSoldiers = 0;
    let exemptAllSoldiers = 0;

    for (const s of scopeSoldiers) {
      if (s.healthCategory === 'tam_mien') {
        exemptAllSoldiers++;
        continue;
      }
      const requiredEx = exercises.filter((ex) => !s.exemptExerciseIds.includes(ex.id));
      totalCells += requiredEx.length;
      let doneForSoldier = 0;
      for (const ex of requiredEx) {
        if (resultKeySet.has(`${s.id}::${ex.id}`)) {
          doneForSoldier++;
          filledCells++;
        }
      }
      if (doneForSoldier > 0) anyScoredSoldiers++;
      if (requiredEx.length > 0 && doneForSoldier >= requiredEx.length) {
        fullyScoredSoldiers++;
      }
    }

    const activeSoldiersCount = Math.max(0, scopeSoldiers.length - exemptAllSoldiers);
    const overallCompletionPct =
      totalCells > 0 ? Math.round((filledCells / totalCells) * 1000) / 10 : 0;

    const scopedCompanies =
      activeSession.unitScope && activeSession.unitScope !== 'all'
        ? companies.filter((c) => c.id === activeSession.unitScope)
        : companies;

    const companyRows = scopedCompanies.map((comp) => {
      const compSoldiers = scopeSoldiers.filter(
        (s) => s.companyId === comp.id && s.healthCategory !== 'tam_mien'
      );
      let compTotalCells = 0;
      let compFilledCells = 0;
      let scoredSoldiers = 0;
      for (const s of compSoldiers) {
        const reqEx = exercises.filter((ex) => !s.exemptExerciseIds.includes(ex.id));
        compTotalCells += reqEx.length;
        let done = 0;
        for (const ex of reqEx) {
          if (resultKeySet.has(`${s.id}::${ex.id}`)) {
            done++;
            compFilledCells++;
          }
        }
        if (done > 0) scoredSoldiers++;
      }
      const pct =
        compTotalCells > 0 ? Math.round((compFilledCells / compTotalCells) * 100) : 0;
      return {
        id: comp.id,
        name: comp.name,
        total: compSoldiers.length,
        scoredSoldiers,
        pct,
        remaining: Math.max(0, compSoldiers.length - scoredSoldiers),
      };
    });

    const stationRows = exercises.map((ex) => {
      const eligible = scopeSoldiers.filter(
        (s) => s.healthCategory !== 'tam_mien' && !s.exemptExerciseIds.includes(ex.id)
      );
      let done = 0;
      for (const s of eligible) {
        if (resultKeySet.has(`${s.id}::${ex.id}`)) done++;
      }
      const total = eligible.length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 100;
      return {
        id: ex.id,
        name: ex.name,
        category: ex.category,
        done,
        total,
        missing: Math.max(0, total - done),
        pct,
      };
    });

    return {
      totalTargetSoldiers: activeSoldiersCount,
      anyScoredSoldiers,
      fullyScoredSoldiers,
      exemptAllSoldiers,
      overallCompletionPct,
      totalCells,
      filledCells,
      companyRows,
      stationRows,
    };
  }, [activeSession, companies, data.exercises, data.results, data.soldiers]);

  if (!activeSession) return null;

  const incompleteStations = progress.stationRows.filter((st) => st.missing > 0);
  const completedStationsCount = progress.stationRows.length - incompleteStations.length;
  const uniqueDevices = activeClients.slice(0, 5);

  return (
    <div className="bg-white border border-[#DDD0B1] rounded-lg p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3.5 border-b border-[#EDE4CE]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="w-4 h-4 text-[#7C1D1B] shrink-0" />
            <h3 className="font-display text-base font-bold text-[#3A1B12]">
              Tiến độ chấm điểm trực tiếp thao trường (LAN)
            </h3>
            {activeSession.isLocked && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C1D1B]">
                <Lock className="w-3.5 h-3.5" />
                Đã khóa biên bản
              </span>
            )}
          </div>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Đợt: <strong className="text-[#3A1B12]">{activeSession.title}</strong> · Cập nhật tức thì khi cán bộ nhập điểm từ iPhone / Android / máy tính trong mạng nội bộ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-[#4A2F24] bg-[#FBF6E8] border border-[#E2D4B4] rounded px-3 py-1.5">
            <Radio
              className={`w-3.5 h-3.5 shrink-0 ${
                wsConnected ? 'text-[#1F6B3B]' : 'text-[#9A6700]'
              }`}
            />
            <span className="font-mono tabular-nums font-semibold text-[#3A1B12]">
              {Math.max(1, activeClients.length)} thiết bị LAN
            </span>
            <span className="text-[#856A56]">·</span>
            <span className={wsConnected ? 'text-[#1F6B3B] font-medium' : 'text-[#9A6700]'}>
              {wsConnected ? 'Đang đồng bộ' : 'Đang nối lại'}
            </span>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => onNavigate('scoring')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
            >
              <ClipboardEdit className="w-3.5 h-3.5" />
              Mở chấm điểm thao trường
            </button>
          )}
        </div>
      </div>

      {/* Overall Completion Track + Connected Officers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-8 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="font-semibold text-[#3A1B12]">
              Tiến độ hoàn thành toàn đợt kiểm tra
            </span>
            <span className="font-mono tabular-nums text-[#4A2F24]">
              <strong className="text-base text-[#7C1D1B]">
                {progress.overallCompletionPct.toFixed(1)}%
              </strong>{' '}
              ({progress.filledCells}/{progress.totalCells} lượt môn ·{' '}
              {progress.fullyScoredSoldiers}/{progress.totalTargetSoldiers} quân nhân đủ tất cả môn)
            </span>
          </div>
          <div className="h-3 w-full bg-[#EFE7D3] rounded-md overflow-hidden border border-[#E2D4B4]">
            <div
              className={`h-full transition-all duration-300 ${
                progress.overallCompletionPct >= 100
                  ? 'bg-[#1F6B3B]'
                  : progress.overallCompletionPct >= 50
                    ? 'bg-[#1D5B8C]'
                    : 'bg-[#C6942D]'
              }`}
              style={{width: `${Math.min(100, Math.max(0, progress.overallCompletionPct))}%`}}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B4E3D] font-mono tabular-nums">
            <span>
              Đã có điểm: {progress.anyScoredSoldiers}/{progress.totalTargetSoldiers} QN
              {progress.exemptAllSoldiers > 0 ? ` · Tạm miễn: ${progress.exemptAllSoldiers} QN` : ''}
            </span>
            <span>
              Trạm hoàn tất: {completedStationsCount}/{progress.stationRows.length} nội dung
            </span>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#FFFDF8] border border-[#EDE4CE] rounded-lg p-3">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-[#3A1B12] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#7C1D1B]" />
              Cán bộ đang trực tuyến
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#6B4E3D]">
              {activeClients.length} kết nối
            </span>
          </div>
          {uniqueDevices.length === 0 ? (
            <p className="text-[11px] text-[#6B4E3D]">
              Máy chủ nội bộ sẵn sàng nhận điểm từ các thiết bị LAN.
            </p>
          ) : (
            <div className="space-y-1">
              {uniqueDevices.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 text-[11px] text-[#4A2F24]"
                >
                  <span className="truncate font-medium">{c.fullName}</span>
                  <span className="font-mono tabular-nums text-[#856A56] shrink-0">{c.ip}</span>
                </div>
              ))}
              {activeClients.length > 5 && (
                <p className="text-[11px] text-[#856A56]">
                  +{activeClients.length - 5} thiết bị khác đang mở
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Per-Company & Per-Station Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-[#EDE4CE]">
        {/* Company Progress */}
        <div className="lg:col-span-5 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[#6B4E3D]">
            Tiến độ theo Đại đội
          </p>
          <div className="space-y-2">
            {progress.companyRows.map((comp) => (
              <div key={comp.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#3A1B12] truncate">{comp.name}</span>
                  <span className="font-mono tabular-nums text-[#4A2F24] shrink-0">
                    <strong>{comp.pct}%</strong>{' '}
                    <span className="text-[#856A56]">
                      ({comp.scoredSoldiers}/{comp.total} QN)
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#EFE7D3] rounded overflow-hidden">
                  <div
                    className={`h-full ${comp.pct >= 100 ? 'bg-[#1F6B3B]' : 'bg-[#7C1D1B]'}`}
                    style={{width: `${Math.min(100, Math.max(0, comp.pct))}%`}}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Station Progress */}
        <div className="lg:col-span-7 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-[#6B4E3D]">
              Tiến độ từng trạm môn thi
            </p>
            <span className="text-[11px] text-[#6B4E3D]">
              {incompleteStations.length === 0 ? (
                <span className="inline-flex items-center gap-1 text-[#1F6B3B] font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Tất cả trạm đã hoàn tất
                </span>
              ) : (
                `Còn ${incompleteStations.length} trạm chưa đủ quân số`
              )}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {progress.stationRows.map((st) => (
              <div
                key={st.id}
                className={`border rounded px-2.5 py-2 text-xs ${
                  st.missing === 0
                    ? 'bg-[#F0FDF4] border-[#BBF7D0]'
                    : 'bg-[#FFFDF8] border-[#E2D4B4]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-[#3A1B12] truncate" title={st.name}>
                    {st.name}
                  </span>
                  <span
                    className={`font-mono tabular-nums text-[11px] font-bold shrink-0 ${
                      st.missing === 0 ? 'text-[#1F6B3B]' : 'text-[#9A6700]'
                    }`}
                  >
                    {st.pct}%
                  </span>
                </div>
                <p className="text-[11px] font-mono tabular-nums text-[#6B4E3D] mt-0.5">
                  {st.done}/{st.total} QN
                  {st.missing > 0 ? ` · còn ${st.missing}` : ' · Đủ'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
