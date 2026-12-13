import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, Save, Search, X} from 'lucide-react';
import {api} from '../lib/api.ts';
import {
  GRADE_LABELS,
  HEALTH_CATEGORY_LABELS,
  computePeriodicMonthlyOrdinals,
  evaluateExerciseGrade,
  evaluateOverallSoldierGrade,
  findStandard,
  formatDateVi,
  formatMeasurementValue,
  formatStandardThreshold,
  getAgeGroup,
  getExerciseUnitLabel,
  parseMeasurementInput,
} from '../shared/scoring.ts';
import type {
  AuthUser,
  BootstrapSnapshot,
  Exercise,
  FitnessStandard,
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

function getSmartPlaceholder(ex: Exercise, std: FitnessStandard | undefined): string {
  if (ex.unit === 'dat_khong_dat') return 'Đạt / Chưa đạt';
  if (std) {
    return formatStandardThreshold(std.khaThreshold, ex.unit);
  }
  if (ex.unit === 'giay') return '13"6';
  if (ex.unit === 'phut_giay') return "12'30";
  if (ex.unit === 'lan') return '19';
  if (ex.unit === 'met') return '4,70';
  return '';
}

function formatInputInitialValue(rawValue: number, ex: Exercise): string {
  if (ex.unit === 'dat_khong_dat') return rawValue >= 1 ? '1' : '0';
  if (ex.unit === 'phut_giay') return formatStandardThreshold(rawValue, 'phut_giay');
  if (ex.unit === 'giay') return formatStandardThreshold(rawValue, 'giay');
  if (ex.unit === 'met') return formatStandardThreshold(rawValue, 'met');
  return String(Math.round(rawValue));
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
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);
  const standardSets = useMemo(() => data.standardSets || [], [data.standardSets]);
  const periodicOrdinals = useMemo(
    () => computePeriodicMonthlyOrdinals(data.sessions),
    [data.sessions]
  );

  const [sessionId, setSessionId] = useState<string>(
    data.sessions.find((s) => s.status === 'active')?.id || data.sessions[0]?.id || ''
  );
  const currentSession = useMemo(
    () => data.sessions.find((s) => s.id === sessionId) || data.sessions[0] || null,
    [data.sessions, sessionId]
  );
  const activeStandardSetId = useMemo(() => {
    if (currentSession?.standardSetId) return currentSession.standardSetId;
    return standardSets.find((s) => s.isDefault)?.id || standardSets[0]?.id || undefined;
  }, [currentSession, standardSets]);
  const activeStandardSetName = useMemo(
    () => standardSets.find((s) => s.id === activeStandardSetId)?.name || '',
    [standardSets, activeStandardSetId]
  );

  const [companyId, setCompanyId] = useState<string>(
    currentUser.role === 'officer' && currentUser.companyId
      ? currentUser.companyId
      : companies[0]?.id || 'all'
  );
  const [platoonId, setPlatoonId] = useState<string>('all');
  const [selectedSoldierId, setSelectedSoldierId] = useState<string>('all');
  const [soldierSearch, setSoldierSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Draft map keyed by `${soldierId}::${exerciseId}`
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  // Ordered Tiêu chuẩn categories from current exercises
  const categories = useMemo(() => {
    const list: Array<{name: string; count: number}> = [];
    const seen = new Map<string, number>();
    for (const ex of data.exercises) {
      const cat = ex.category || 'Khác';
      const idx = seen.get(cat);
      if (idx === undefined) {
        seen.set(cat, list.length);
        list.push({name: cat, count: 1});
      } else {
        list[idx].count++;
      }
    }
    return list;
  }, [data.exercises]);

  const visibleExercises = useMemo(() => {
    if (categoryFilter === 'all') return data.exercises;
    return data.exercises.filter((e) => (e.category || 'Khác') === categoryFilter);
  }, [data.exercises, categoryFilter]);

  // Grouped visible exercises by Tiêu chuẩn (preserves sort order for 2-row header)
  const groupedVisibleExercises = useMemo(() => {
    const groups: Array<{category: string; exercises: Exercise[]}> = [];
    for (const ex of visibleExercises) {
      const cat = ex.category || 'Khác';
      const last = groups[groups.length - 1];
      if (last && last.category === cat) {
        last.exercises.push(ex);
      } else {
        groups.push({category: cat, exercises: [ex]});
      }
    }
    return groups;
  }, [visibleExercises]);

  const visiblePlatoons = useMemo(
    () => (companyId === 'all' ? platoons : platoons.filter((p) => p.parentId === companyId)),
    [platoons, companyId]
  );

  const unitSoldiers = useMemo(() => {
    return data.soldiers.filter((s) => {
      if (companyId !== 'all' && s.companyId !== companyId) return false;
      if (platoonId !== 'all' && s.platoonId !== platoonId) return false;
      return true;
    });
  }, [data.soldiers, companyId, platoonId]);

  const visibleSoldiers = useMemo(() => {
    const q = soldierSearch.trim().toLowerCase();
    return unitSoldiers.filter((s) => {
      if (selectedSoldierId !== 'all' && s.id !== selectedSoldierId) return false;
      if (q) {
        const hay = `${s.code} ${s.fullName} ${s.rank}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unitSoldiers, selectedSoldierId, soldierSearch]);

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
            const inputStr =
              !existing.isExempt && existing.rawValue !== null
                ? formatInputInitialValue(existing.rawValue, ex)
                : '';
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
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#3A1B12]">
            Nhập điểm nhanh & Tự động xếp loại theo tiêu chuẩn
          </h2>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Phút:giây nhập dạng <span className="font-mono">12&apos;30</span> hoặc <span className="font-mono">12:30</span> · Giây nhập <span className="font-mono">13&quot;3</span> hoặc <span className="font-mono">13.3</span> · Mét nhập <span className="font-mono">4,70</span> hoặc <span className="font-mono">4.7</span>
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

      {/* Filters & Active Standard Set Info */}
      <div className="bg-white border border-[#DDD0B1] rounded-lg p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#6B4E3D] mb-1">Đợt kiểm tra</label>
            <select
              value={sessionId}
              onChange={(e) => handleSessionChange(e.target.value)}
              className="w-full px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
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
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#6B4E3D] mb-1">Đại đội</label>
            <select
              value={companyId}
              onChange={(e) => {
                setCompanyId(e.target.value);
                setPlatoonId('all');
                setSelectedSoldierId('all');
              }}
              disabled={currentUser.role === 'officer' && Boolean(currentUser.companyId)}
              className="w-full px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
            >
              <option value="all">Toàn đơn vị</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#6B4E3D] mb-1">Trung đội</label>
            <select
              value={platoonId}
              onChange={(e) => {
                setPlatoonId(e.target.value);
                setSelectedSoldierId('all');
              }}
              className="w-full px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
            >
              <option value="all">Tất cả Trung đội</option>
              {visiblePlatoons.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#6B4E3D] mb-1">
              Lọc theo học viên / quân nhân
            </label>
            <select
              value={selectedSoldierId}
              onChange={(e) => setSelectedSoldierId(e.target.value)}
              className="w-full px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
            >
              <option value="all">Tất cả học viên ({unitSoldiers.length})</option>
              {unitSoldiers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.rank} {s.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Standard Set Banner (Read-only from selected session) + Quick Student Search */}
        <div className="pt-2.5 border-t border-[#EDE4CE] flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="text-xs text-[#6B4E3D]">
            <span>Bộ tiêu chuẩn áp dụng: </span>
            <span className="font-semibold text-[#7C1D1B]">
              {activeStandardSetName || 'Tiêu chuẩn mặc định'}
            </span>
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-[#6B4E3D] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={soldierSearch}
              onChange={(e) => setSoldierSearch(e.target.value)}
              placeholder="Tìm nhanh tên hoặc mã học viên..."
              className="w-full pl-8 pr-7 py-1 text-xs bg-[#F4ECD8] border border-[#DDD0B1] rounded focus:outline-none focus:bg-white focus:border-[#7C1D1B]"
            />
            {soldierSearch && (
              <button
                type="button"
                onClick={() => setSoldierSearch('')}
                className="p-0.5 text-[#6B4E3D] hover:text-[#3A1B12] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="Xóa từ khóa"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category (Tiêu chuẩn) Quick Filter Tabs */}
        <div className="pt-2 border-t border-[#EDE4CE] flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[#6B4E3D] mr-1">Tiêu chuẩn:</span>
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                : 'bg-[#FBF6E8] text-[#3A1B12] border-[#DDD0B1] hover:bg-[#F4ECD8]'
            }`}
          >
            Tất cả ({data.exercises.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => setCategoryFilter(cat.name)}
              className={`px-3 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                categoryFilter === cat.name
                  ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                  : 'bg-white text-[#3A1B12] border-[#DDD0B1] hover:bg-[#F4ECD8]'
              }`}
            >
              {cat.name} ({cat.count})
            </button>
          ))}
        </div>
      </div>

      {/* Spreadsheet Matrix */}
      <div className="bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              {/* Row 1: Tiêu chuẩn Group Headers */}
              <tr className="bg-[#7C1D1B] text-white text-xs font-semibold">
                <th
                  rowSpan={2}
                  className="py-2.5 px-3 sticky left-0 bg-[#7C1D1B] z-20 min-w-[200px] border-r border-white/20"
                >
                  Quân nhân
                </th>
                <th
                  rowSpan={2}
                  className="py-2.5 px-3 whitespace-nowrap min-w-[125px] border-r border-white/20"
                >
                  Đơn vị
                </th>
                {groupedVisibleExercises.map((grp, gIdx) => (
                  <th
                    key={grp.category}
                    colSpan={grp.exercises.length}
                    className={`py-2 px-3 text-center border-r border-white/25 whitespace-nowrap ${
                      gIdx % 2 === 0 ? 'bg-[#5B1312]' : 'bg-[#7C1D1B]'
                    }`}
                  >
                    {grp.category}
                  </th>
                ))}
                <th
                  rowSpan={2}
                  className="py-2.5 px-3 text-center whitespace-nowrap min-w-[115px]"
                >
                  Xếp loại chung
                </th>
              </tr>

              {/* Row 2: Individual Exercise + Live Giỏi/Khá/Đạt Thresholds */}
              <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-xs font-semibold text-[#3A1B12]">
                {visibleExercises.map((ex) => {
                  const std = findStandard(data.standards, ex.id, activeStandardSetId);
                  return (
                    <th
                      key={ex.id}
                      className="py-2 px-3 min-w-[162px] border-r border-[#E2D4B7] align-top"
                    >
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span className="text-[#3A1B12] font-semibold leading-snug">{ex.name}</span>
                        <span className="text-[10px] font-normal text-[#7A5E4A] shrink-0">
                          {getExerciseUnitLabel(ex)}
                        </span>
                      </div>
                      {std && ex.unit !== 'dat_khong_dat' ? (
                        <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono tabular-nums font-normal">
                          <span className="text-[#1F6B3B]" title="Mức Giỏi">
                            G:{formatStandardThreshold(std.gioiThreshold, ex.unit)}
                          </span>
                          <span className="text-[#C9B37E]">·</span>
                          <span className="text-[#1D5B8C]" title="Mức Khá">
                            K:{formatStandardThreshold(std.khaThreshold, ex.unit)}
                          </span>
                          <span className="text-[#C9B37E]">·</span>
                          <span className="text-[#9A6700]" title="Mức Đạt">
                            Đ:{formatStandardThreshold(std.datThreshold, ex.unit)}
                          </span>
                        </div>
                      ) : (
                        <div className="mt-1 text-[10px] font-normal text-[#7A5E4A]">
                          {ex.unit === 'dat_khong_dat' ? 'Đạt / Chưa đạt' : 'Chưa cấu hình mức chuẩn'}
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE4CE] text-sm">
              {visibleSoldiers.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleExercises.length + 3}
                    className="py-10 text-center text-sm text-[#6B4E3D]"
                  >
                    Không có quân nhân nào trong đơn vị đang chọn.
                  </td>
                </tr>
              ) : (
                visibleSoldiers.map((soldier) => {
                  const ageGroup = getAgeGroup(soldier.birthYear);
                  const canEditSoldier =
                    canEdit &&
                    (currentUser.role === 'commander' ||
                      !currentUser.companyId ||
                      currentUser.companyId === soldier.companyId);

                  // Compute live preview results for ALL exercises of this soldier
                  const previewResults: TestResult[] = data.exercises.map((ex) => {
                    const key = `${soldier.id}::${ex.id}`;
                    const cell = drafts[key] || {value: '', isExempt: false};
                    const raw = cell.isExempt
                      ? null
                      : parseMeasurementInput(cell.value, ex.unit, ex.unitLabel);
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
                      <td className="py-2.5 px-3 sticky left-0 z-10 bg-white border-r border-[#EDE4CE]">
                        <div className="font-medium text-[#3A1B12] leading-tight">{soldier.fullName}</div>
                        <div className="text-xs text-[#6B4E3D] mt-0.5">
                          <span className="font-mono">{soldier.code}</span> · {soldier.rank}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-xs text-[#6B4E3D] border-r border-[#EDE4CE] whitespace-nowrap">
                        <div>{unitMap.get(soldier.companyId) || '—'}</div>
                        {soldier.healthCategory === 'tam_mien' ? (
                          <div className="text-[11px] text-[#B91C1C] font-medium">
                            {HEALTH_CATEGORY_LABELS[soldier.healthCategory]}
                          </div>
                        ) : (
                          soldier.platoonId && (
                            <div className="text-[11px] text-[#856A56]">
                              {unitMap.get(soldier.platoonId)}
                            </div>
                          )
                        )}
                      </td>

                      {visibleExercises.map((ex) => {
                        const key = `${soldier.id}::${ex.id}`;
                        const cell = drafts[key] || {value: '', isExempt: false};
                        const preview = previewResults.find((r) => r.exerciseId === ex.id)!;
                        const std = findStandard(data.standards, ex.id, activeStandardSetId);
                        const isDirty = dirtyKeys.has(key);
                        const hasHealthExemption =
                          soldier.healthCategory === 'tam_mien' ||
                          soldier.exemptExerciseIds.includes(ex.id);

                        return (
                          <td
                            key={ex.id}
                            className={`py-2 px-3 align-top border-r border-[#F0E6CE] ${
                              isDirty ? 'bg-[#FBF8EE]' : ''
                            }`}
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
                                      placeholder={getSmartPlaceholder(ex, std)}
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
                        <div className={`text-xs ${GRADE_STYLE[overall.grade]}`}>
                          {GRADE_LABELS[overall.grade]}
                        </div>
                        {overall.completedCount > 0 && (
                          <div className="text-[10px] text-[#856A56] font-mono tabular-nums mt-0.5">
                            {overall.completedCount} môn
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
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

