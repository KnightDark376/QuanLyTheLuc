import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, Save} from 'lucide-react';
import {api} from '../lib/api.ts';
import {
  GRADE_LABELS,
  calculateAge,
  evaluateExerciseGrade,
  evaluateOverallSoldierGrade,
  findStandard,
  formatMeasurementValue,
  getAgeGroup,
  parseMeasurementInput,
} from '../shared/scoring.ts';
import type {
  AuthUser,
  BootstrapSnapshot,
  Exercise,
  GradeLevel,
  TestResult,
} from '../shared/types.ts';

interface QuickScoreViewProps {
  data: BootstrapSnapshot;
  currentUser: AuthUser;
  onMutated: () => Promise<void>;
  onToast: (msg: string) => void;
}

interface CellDraft {
  value: string;
  isExempt: boolean;
}

const GRADE_STYLE: Record<GradeLevel, string> = {
  gioi: 'text-[#1F6B3B] font-semibold',
  kha: 'text-[#1D5B8C] font-semibold',
  dat: 'text-[#9A6700] font-medium',
  khong_dat: 'text-[#B91C1C] font-semibold',
  mien: 'text-[#6B4E3D]',
  chua_nhap: 'text-[#869288]',
};

function getPlaceholder(ex: Exercise): string {
  if (ex.unit === 'giay') return '13.4';
  if (ex.unit === 'phut_giay') return '12:45';
  if (ex.unit === 'lan') return '12';
  if (ex.unit === 'met') return '2.3';
  return 'Đạt / Chưa đạt';
}

export const QuickScoreView: React.FC<QuickScoreViewProps> = ({
  data,
  currentUser,
  onMutated,
  onToast,
}) => {
  const canEdit = currentUser.role === 'commander' || currentUser.role === 'officer';
  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const platoons = useMemo(() => data.units.filter((u) => u.type === 'platoon'), [data.units]);

  const [sessionId, setSessionId] = useState<string>(
    data.sessions.find((s) => s.status === 'active')?.id || data.sessions[0]?.id || ''
  );
  const currentSession = useMemo(
    () => data.sessions.find((s) => s.id === sessionId) || data.sessions[0] || null,
    [data.sessions, sessionId]
  );
  const activeStandardSetId = useMemo(() => {
    if (currentSession?.standardSetId) return currentSession.standardSetId;
    return (
      data.standardSets?.find((s) => s.isDefault)?.id || data.standardSets?.[0]?.id || undefined
    );
  }, [currentSession, data.standardSets]);
  const activeStandardSetName = useMemo(
    () => data.standardSets?.find((s) => s.id === activeStandardSetId)?.name || '',
    [data.standardSets, activeStandardSetId]
  );

  const [companyId, setCompanyId] = useState<string>(
    currentUser.role === 'officer' && currentUser.companyId
      ? currentUser.companyId
      : companies[0]?.id || 'all'
  );
  const [platoonId, setPlatoonId] = useState<string>('all');
  const [showOptionalExercises, setShowOptionalExercises] = useState(false);

  // Draft map keyed by `${soldierId}::${exerciseId}`
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const visibleExercises = useMemo(
    () => (showOptionalExercises ? data.exercises : data.exercises.filter((e) => e.isMandatory)),
    [data.exercises, showOptionalExercises]
  );

  const visiblePlatoons = useMemo(
    () => (companyId === 'all' ? platoons : platoons.filter((p) => p.parentId === companyId)),
    [platoons, companyId]
  );

  const visibleSoldiers = useMemo(() => {
    return data.soldiers.filter((s) => {
      if (companyId !== 'all' && s.companyId !== companyId) return false;
      if (platoonId !== 'all' && s.platoonId !== platoonId) return false;
      return true;
    });
  }, [data.soldiers, companyId, platoonId]);

  // Populate drafts whenever sessionId or underlying server results change (without overwriting active dirty edits)
  useEffect(() => {
    const sessionResults = data.results.filter((r) => r.sessionId === sessionId);
    const resMap = new Map(sessionResults.map((r) => [`${r.soldierId}::${r.exerciseId}`, r]));

    setDrafts((prev) => {
      const next: Record<string, CellDraft> = {};
      for (const s of data.soldiers) {
        for (const ex of data.exercises) {
          const key = `${s.id}::${ex.id}`;
          if (dirtyKeys.has(key) && prev[key]) {
            next[key] = prev[key];
            continue;
          }
          const existing = resMap.get(key);
          const defaultExempt =
            s.healthCategory === 'tam_mien' || s.exemptExerciseIds.includes(ex.id);
          if (existing) {
            let inputStr = '';
            if (!existing.isExempt && existing.rawValue !== null) {
              if (ex.unit === 'dat_khong_dat') {
                inputStr = existing.rawValue >= 1 ? '1' : '0';
              } else if (ex.unit === 'phut_giay') {
                inputStr = formatMeasurementValue(existing.rawValue, 'phut_giay');
              } else {
                inputStr = String(existing.rawValue);
              }
            }
            next[key] = {value: inputStr, isExempt: existing.isExempt};
          } else {
            next[key] = {value: '', isExempt: defaultExempt};
          }
        }
      }
      return next;
    });
  }, [data.exercises, data.results, data.soldiers, sessionId, dirtyKeys]);

  const handleSessionChange = (nextSessionId: string) => {
    setDirtyKeys(new Set());
    setSessionId(nextSessionId);
  };

  const updateCell = (soldierId: string, exerciseId: string, patch: Partial<CellDraft>) => {
    const key = `${soldierId}::${exerciseId}`;
    setDrafts((prev) => ({
      ...prev,
      [key]: {...(prev[key] || {value: '', isExempt: false}), ...patch},
    }));
    setDirtyKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const handleSaveBatch = async () => {
    if (!sessionId || dirtyKeys.size === 0) return;
    setSaving(true);
    try {
      const entries: Array<{
        soldierId: string;
        exerciseId: string;
        inputValue: string;
        isExempt: boolean;
      }> = [];

      for (const key of dirtyKeys) {
        const [soldierId, exerciseId] = key.split('::');
        const cell = drafts[key];
        if (!cell) continue;
        entries.push({
          soldierId,
          exerciseId,
          inputValue: cell.value,
          isExempt: cell.isExempt,
        });
      }

      const res = await api.saveResultsBatch(sessionId, entries);
      setDirtyKeys(new Set());
      await onMutated();
      onToast(`Đã lưu và đồng bộ LAN ${res.savedCount} kết quả kiểm tra`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi khi lưu kết quả');
    } finally {
      setSaving(false);
    }
  };

  if (data.sessions.length === 0) {
    return (
      <div className="bg-white border border-[#DDD0B1] rounded-lg p-10 text-center text-sm text-[#6B4E3D]">
        Chưa có đợt kiểm tra nào. Vui lòng tạo một đợt kiểm tra trong mục Lịch kiểm tra trước khi nhập điểm.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#3A1B12]">
            Nhập kết quả nhanh & Tự động xếp loại
          </h2>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            {activeStandardSetName ? `Đang đối chiếu: ${activeStandardSetName} · ` : ''}
            Thời gian nhập dạng <span className="font-mono">12&apos;30</span> hoặc <span className="font-mono">12:30</span>, giây dạng <span className="font-mono">13.3</span> hoặc <span className="font-mono">13&quot;3</span>
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-3">
            {dirtyKeys.size > 0 && (
              <span className="text-xs font-medium text-[#9A6700] tabular-nums whitespace-nowrap">
                {dirtyKeys.size} ô chưa lưu
              </span>
            )}
            <button
              onClick={handleSaveBatch}
              disabled={saving || dirtyKeys.size === 0}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] disabled:opacity-45 text-white text-sm font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Đang lưu & đồng bộ...' : 'Lưu bảng điểm'}
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#DDD0B1] rounded-lg p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[#6B4E3D]">Đợt kiểm tra:</span>
          <select
            value={sessionId}
            onChange={(e) => handleSessionChange(e.target.value)}
            className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
          >
            {data.sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.date})
              </option>
            ))}
          </select>
        </div>

        <select
          value={companyId}
          onChange={(e) => {
            setCompanyId(e.target.value);
            setPlatoonId('all');
          }}
          disabled={currentUser.role === 'officer' && Boolean(currentUser.companyId)}
          className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
        >
          <option value="all">Toàn Tiểu đoàn</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={platoonId}
          onChange={(e) => setPlatoonId(e.target.value)}
          className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
        >
          <option value="all">Tất cả Trung đội</option>
          {visiblePlatoons.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <label className="ml-auto flex items-center gap-2 text-xs text-[#6B4E3D] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showOptionalExercises}
            onChange={(e) => setShowOptionalExercises(e.target.checked)}
            className="accent-[#7C1D1B]"
          />
          Hiện cả bài kiểm tra bổ trợ
        </label>
      </div>

      {/* Spreadsheet Matrix */}
      <div className="bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-xs font-semibold text-[#6B4E3D]">
                <th className="py-3 px-3 sticky left-0 bg-[#F4ECD8] z-10 min-w-[200px]">
                  Quân nhân
                </th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Tuổi / GT</th>
                {visibleExercises.map((ex) => (
                  <th key={ex.id} className="py-3 px-3 min-w-[148px]">
                    <div className="text-[#3A1B12]">{ex.name}</div>
                    <div className="text-[11px] font-normal text-[#7A5E4A]">
                      {ex.unit === 'giay'
                        ? 'Giây (thấp hơn tốt hơn)'
                        : ex.unit === 'phut_giay'
                          ? 'Phút:Giây (VD 12:45)'
                          : ex.unit === 'lan'
                            ? 'Số lần'
                            : ex.unit === 'met'
                              ? 'Mét'
                              : 'Đạt / Chưa đạt'}
                    </div>
                  </th>
                ))}
                <th className="py-3 px-3 text-center whitespace-nowrap min-w-[115px]">
                  Xếp loại chung
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE4CE] text-sm">
              {visibleSoldiers.map((soldier) => {
                const ageGroup = getAgeGroup(soldier.birthYear);
                const canEditSoldier =
                  canEdit &&
                  (currentUser.role === 'commander' ||
                    !currentUser.companyId ||
                    currentUser.companyId === soldier.companyId);

                // Compute live preview results for this soldier
                const previewResults: TestResult[] = data.exercises.map((ex) => {
                  const key = `${soldier.id}::${ex.id}`;
                  const cell = drafts[key] || {value: '', isExempt: false};
                  const raw = cell.isExempt ? null : parseMeasurementInput(cell.value, ex.unit);
                  const std = findStandard(data.standards, ex.id, activeStandardSetId);
                  const grade = evaluateExerciseGrade(raw, ex, std, cell.isExempt, ageGroup);
                  return {
                    id: key,
                    sessionId,
                    soldierId: soldier.id,
                    exerciseId: ex.id,
                    rawValue: raw,
                    displayValue: cell.isExempt ? 'Miễn' : formatMeasurementValue(raw, ex.unit),
                    grade,
                    isExempt: cell.isExempt,
                    note: '',
                    recordedBy: '',
                    updatedAt: '',
                  };
                });

                const overall = evaluateOverallSoldierGrade(soldier, previewResults, data.exercises);

                return (
                  <tr key={soldier.id} className="hover:bg-[#FBF7EC]">
                    <td className="py-2.5 px-3 sticky left-0 bg-white border-r border-[#EDE4CE]">
                      <div className="font-medium text-[#3A1B12] leading-tight">{soldier.fullName}</div>
                      <div className="text-xs text-[#6B4E3D] mt-0.5">
                        <span className="font-mono">{soldier.code}</span> · {soldier.rank}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-center text-xs text-[#6B4E3D] font-mono tabular-nums whitespace-nowrap">
                      {calculateAge(soldier.birthYear)} · {soldier.gender === 'nam' ? 'Nam' : 'Nữ'}
                    </td>

                    {visibleExercises.map((ex) => {
                      const key = `${soldier.id}::${ex.id}`;
                      const cell = drafts[key] || {value: '', isExempt: false};
                      const preview = previewResults.find((r) => r.exerciseId === ex.id)!;
                      const isDirty = dirtyKeys.has(key);
                      const hasHealthExemption =
                        soldier.healthCategory === 'tam_mien' ||
                        soldier.exemptExerciseIds.includes(ex.id);

                      return (
                        <td
                          key={ex.id}
                          className={`py-2 px-3 align-top ${isDirty ? 'bg-[#FBF8EE]' : ''}`}
                        >
                          {cell.isExempt ? (
                            <div className="flex items-center justify-between gap-2 py-1">
                              <span className="text-xs font-medium text-[#9A6700]">
                                Miễn {hasHealthExemption ? '(Y tế)' : ''}
                              </span>
                              {canEditSoldier && (
                                <button
                                  type="button"
                                  onClick={() => updateCell(soldier.id, ex.id, {isExempt: false})}
                                  className="text-[11px] text-[#6B4E3D] hover:text-[#3A1B12] underline cursor-pointer"
                                >
                                  Chấm điểm
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                {ex.unit === 'dat_khong_dat' ? (
                                  <select
                                    value={cell.value}
                                    disabled={!canEditSoldier}
                                    onChange={(e) =>
                                      updateCell(soldier.id, ex.id, {value: e.target.value})
                                    }
                                    className="w-full px-2 py-1 text-xs font-medium border border-[#DDD0B1] rounded bg-white focus:outline-none focus:border-[#7C1D1B] disabled:bg-[#F4ECD8]"
                                  >
                                    <option value="">— Chọn —</option>
                                    <option value="1">Đạt</option>
                                    <option value="0">Chưa đạt</option>
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    value={cell.value}
                                    disabled={!canEditSoldier}
                                    onChange={(e) =>
                                      updateCell(soldier.id, ex.id, {value: e.target.value})
                                    }
                                    placeholder={getPlaceholder(ex)}
                                    className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-[#DDD0B1] rounded bg-white focus:outline-none focus:border-[#7C1D1B] disabled:bg-[#F4ECD8]"
                                  />
                                )}
                              </div>
                              <div className="flex items-center justify-between text-[11px]">
                                <span className={GRADE_STYLE[preview.grade]}>
                                  {GRADE_LABELS[preview.grade]}
                                </span>
                                {canEditSoldier && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateCell(soldier.id, ex.id, {isExempt: true, value: ''})
                                    }
                                    className="text-[#856A56] hover:text-[#9A6700] cursor-pointer"
                                    title="Đánh dấu miễn nội dung này"
                                  >
                                    Miễn
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                      );
                    })}

                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span className={`text-xs ${GRADE_STYLE[overall.grade]}`}>
                        {GRADE_LABELS[overall.grade]}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!canEdit && (
          <div className="px-4 py-2.5 bg-[#F4ECD8] border-t border-[#DDD0B1] text-xs text-[#6B4E3D] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#7C1D1B]" />
            Tài khoản Người xem ở chế độ chỉ đọc. Liên hệ Chỉ huy hoặc Cán bộ huấn luyện để cập nhật điểm.
          </div>
        )}
      </div>
    </div>
  );
};
