import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudOff,
  Filter,
  LayoutList,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  Save,
  Search,
  Table2,
  Target,
  Unlock,
  X,
} from 'lucide-react';
import {api} from '../lib/api.ts';
import {
  enqueueOfflineEntries,
  flushOfflineQueue,
  isLikelyNetworkError,
  loadOfflineQueue,
  type OfflineScoreEntry,
} from '../lib/offlineQueue.ts';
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
import {FieldStopwatchPanel} from './FieldStopwatchPanel.tsx';

interface QuickScoreViewProps {
  data: BootstrapSnapshot;
  currentUser: AuthUser;
  initialSessionId?: string | null;
  wsConnected?: boolean;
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

function getMobileInputMode(ex: Exercise): React.HTMLAttributes<HTMLInputElement>['inputMode'] {
  if (ex.unit === 'lan') return 'numeric';
  if (ex.unit === 'giay' || ex.unit === 'met') return 'decimal';
  return 'text';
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
  initialSessionId,
  wsConnected,
  onMutated,
  onToast,
}) => {
  const canEdit = currentUser.role === 'commander' || currentUser.role === 'officer';
  const isCommander = currentUser.role === 'commander';
  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const platoons = useMemo(() => data.units.filter((u) => u.type === 'platoon'), [data.units]);
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);
  const standardSets = useMemo(() => data.standardSets || [], [data.standardSets]);
  const periodicOrdinals = useMemo(
    () => computePeriodicMonthlyOrdinals(data.sessions),
    [data.sessions]
  );

  const [sessionId, setSessionId] = useState<string>(
    initialSessionId ||
      data.sessions.find((s) => s.status === 'active')?.id ||
      data.sessions[0]?.id ||
      ''
  );
  useEffect(() => {
    if (initialSessionId && data.sessions.some((s) => s.id === initialSessionId)) {
      setSessionId(initialSessionId);
      setDirtyKeys(new Set());
    }
  }, [initialSessionId, data.sessions]);

  const currentSession = useMemo(
    () => data.sessions.find((s) => s.id === sessionId) || data.sessions[0] || null,
    [data.sessions, sessionId]
  );
  const isSessionLocked = Boolean(currentSession?.isLocked);
  const effectiveCanEdit = canEdit && !isSessionLocked;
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

  // 3 field modes: Station (1 exercise + stopwatch/+1 counter), Cards (per soldier), Table (full desktop matrix)
  const [viewMode, setViewMode] = useState<'station' | 'cards' | 'table'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? 'cards' : 'table'
  );
  const [stationExerciseId, setStationExerciseId] = useState<string>(
    data.exercises[0]?.id || ''
  );
  const [stationOnlyUnscored, setStationOnlyUnscored] = useState<boolean>(false);
  const [expandedSoldierId, setExpandedSoldierId] = useState<string | null>(null);

  // Draft map keyed by `${soldierId}::${exerciseId}`
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  // Offline field queue persisted in localStorage for dead-zone outdoor Wi-Fi
  const [offlineQueue, setOfflineQueue] = useState<OfflineScoreEntry[]>(() => loadOfflineQueue());
  const [syncingOffline, setSyncingOffline] = useState(false);

  useEffect(() => {
    if (!stationExerciseId && data.exercises[0]?.id) {
      setStationExerciseId(data.exercises[0].id);
    }
  }, [data.exercises, stationExerciseId]);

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

  // Grouped visible exercises by Tiêu chuẩn (preserves sort order for 2-row header & mobile card sections)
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

  // Keep expandedSoldierId synced with visibleSoldiers when in cards mode
  useEffect(() => {
    if (visibleSoldiers.length === 0) {
      setExpandedSoldierId(null);
      return;
    }
    if (!expandedSoldierId || !visibleSoldiers.some((s) => s.id === expandedSoldierId)) {
      setExpandedSoldierId(visibleSoldiers[0].id);
    }
  }, [visibleSoldiers, expandedSoldierId]);

  // Populate drafts whenever sessionId, server results, or offline queue change (without overwriting active dirty edits)
  useEffect(() => {
    const sessionResults = data.results.filter((r) => r.sessionId === sessionId);
    const resMap = new Map(sessionResults.map((r) => [`${r.soldierId}::${r.exerciseId}`, r]));
    const offlineMap = new Map(
      offlineQueue
        .filter((item) => item.sessionId === sessionId)
        .map((item) => [`${item.soldierId}::${item.exerciseId}`, item])
    );

    setDrafts((prev) => {
      const next: Record<string, CellDraft> = {};
      for (const s of data.soldiers) {
        for (const ex of data.exercises) {
          const key = `${s.id}::${ex.id}`;
          if (dirtyKeys.has(key) && prev[key]) {
            next[key] = prev[key];
            continue;
          }
          const queued = offlineMap.get(key);
          if (queued) {
            next[key] = {value: queued.inputValue, isExempt: queued.isExempt};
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
  }, [data.exercises, data.results, data.soldiers, sessionId, dirtyKeys, offlineQueue]);

  const handleFlushOfflineQueue = useCallback(
    async (silent = false) => {
      if (syncingOffline) return;
      const queued = loadOfflineQueue();
      if (queued.length === 0) {
        setOfflineQueue([]);
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!silent) onToast('Vẫn chưa có kết nối Wi-Fi nội bộ — điểm vẫn được giữ an toàn trong bộ nhớ đệm.');
        return;
      }
      setSyncingOffline(true);
      try {
        const res = await flushOfflineQueue((sid, entries) =>
          api.saveResultsBatch(sid, entries)
        );
        setOfflineQueue(res.remaining);
        if (res.syncedCount > 0) {
          await onMutated();
          onToast(`Đã tự động đồng bộ ${res.syncedCount} điểm từ hàng đợi ngoại tuyến lên máy chủ LAN.`);
        }
        if (res.lockedMessages.length > 0) {
          onToast(res.lockedMessages[0]);
        } else if (!silent && res.syncedCount === 0 && res.remaining.length > 0) {
          onToast('Chưa thể kết nối tới máy chủ LAN. Hàng đợi tạm vẫn được bảo toàn.');
        }
      } finally {
        setSyncingOffline(false);
      }
    },
    [onMutated, onToast, syncingOffline]
  );

  // Auto-flush offline queue when network or WebSocket reconnects or app returns to foreground
  useEffect(() => {
    if (wsConnected && offlineQueue.length > 0) {
      handleFlushOfflineQueue(true).catch(() => {});
    }
  }, [wsConnected, offlineQueue.length, handleFlushOfflineQueue]);

  useEffect(() => {
    const onOnline = () => {
      handleFlushOfflineQueue(true).catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        handleFlushOfflineQueue(true).catch(() => {});
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [handleFlushOfflineQueue]);

  const handleSessionChange = (nextSessionId: string) => {
    setDirtyKeys(new Set());
    setSessionId(nextSessionId);
  };

  const updateCell = (soldierId: string, exerciseId: string, patch: Partial<CellDraft>) => {
    if (isSessionLocked) return;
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

  const adjustCounterCell = (soldierId: string, exerciseId: string, delta: number) => {
    if (isSessionLocked) return;
    const key = `${soldierId}::${exerciseId}`;
    const curVal = drafts[key]?.value || '';
    const parsed = parseInt(curVal, 10);
    const base = Number.isNaN(parsed) ? 0 : parsed;
    const nextVal = Math.max(0, base + delta);
    updateCell(soldierId, exerciseId, {value: String(nextVal), isExempt: false});
    try {
      navigator.vibrate?.(15);
    } catch {
      // ignore
    }
  };

  const handleUnlockSession = async () => {
    if (!currentSession || !isCommander) return;
    setUnlocking(true);
    try {
      await api.setSessionLock(currentSession.id, false);
      await onMutated();
      onToast(`Đã mở khóa biên bản đợt "${currentSession.title}".`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể mở khóa biên bản.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleSaveBatch = async () => {
    if (!sessionId || dirtyKeys.size === 0 || isSessionLocked) return;
    setSaving(true);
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

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const nextQueue = enqueueOfflineEntries(
          sessionId,
          currentSession?.title || sessionId,
          entries
        );
        setOfflineQueue(nextQueue);
        setDirtyKeys(new Set());
        onToast(
          `Mất Wi-Fi — Đã lưu tạm ngoại tuyến ${entries.length} kết quả. Tự đồng bộ khi có mạng LAN.`
        );
        return;
      }

      const res = await api.saveResultsBatch(sessionId, entries);
      setDirtyKeys(new Set());
      await onMutated();
      onToast(`Đã lưu và đồng bộ LAN ${res.savedCount} kết quả kiểm tra`);
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        const nextQueue = enqueueOfflineEntries(
          sessionId,
          currentSession?.title || sessionId,
          entries
        );
        setOfflineQueue(nextQueue);
        setDirtyKeys(new Set());
        onToast(
          `Mất kết nối máy chủ LAN — Đã lưu tạm ngoại tuyến ${entries.length} kết quả. Tự đồng bộ khi nối lại Wi-Fi.`
        );
      } else {
        onToast(err instanceof Error ? err.message : 'Lỗi khi lưu kết quả');
      }
    } finally {
      setSaving(false);
    }
  };

  // Precompute live previews for visible soldiers so both mobile cards & desktop table stay identical
  const soldierRows = useMemo(() => {
    return visibleSoldiers.map((soldier) => {
      const ageGroup = getAgeGroup(soldier.birthYear);
      const canEditSoldier =
        effectiveCanEdit &&
        (currentUser.role === 'commander' ||
          !currentUser.companyId ||
          currentUser.companyId === soldier.companyId);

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

      const previewMap = new Map(previewResults.map((r) => [r.exerciseId, r]));
      const overall = evaluateOverallSoldierGrade(soldier, previewResults, data.exercises);

      let soldierDirtyCount = 0;
      for (const ex of data.exercises) {
        if (dirtyKeys.has(`${soldier.id}::${ex.id}`)) soldierDirtyCount++;
      }

      return {soldier, canEditSoldier, previewMap, overall, soldierDirtyCount};
    });
  }, [
    visibleSoldiers,
    effectiveCanEdit,
    currentUser.role,
    currentUser.companyId,
    data.exercises,
    data.standards,
    drafts,
    activeStandardSetId,
    sessionId,
    dirtyKeys,
  ]);

  if (data.sessions.length === 0) {
    return (
      <div className="bg-white border border-[#DDD0B1] rounded-lg p-10 text-center text-sm text-[#6B4E3D]">
        Chưa có đợt kiểm tra nào. Vui lòng tạo một đợt kiểm tra trong mục Lịch kiểm tra trước khi nhập điểm.
      </div>
    );
  }

  const expandedIndex = soldierRows.findIndex((row) => row.soldier.id === expandedSoldierId);
  const stationExercise = useMemo(
    () => data.exercises.find((e) => e.id === stationExerciseId) || data.exercises[0] || null,
    [data.exercises, stationExerciseId]
  );
  const stationUnscoredIds = useMemo(() => {
    const ids = new Set<string>();
    if (!stationExercise) return ids;
    for (const row of soldierRows) {
      const p = row.previewMap.get(stationExercise.id);
      if (p && !p.isExempt && p.rawValue === null) {
        ids.add(row.soldier.id);
      }
    }
    return ids;
  }, [soldierRows, stationExercise]);
  const stationFilteredRows = useMemo(() => {
    if (!stationOnlyUnscored || !stationExercise) return soldierRows;
    return soldierRows.filter((row) => stationUnscoredIds.has(row.soldier.id));
  }, [soldierRows, stationOnlyUnscored, stationExercise, stationUnscoredIds]);

  return (
    <div className={`space-y-4 ${effectiveCanEdit && dirtyKeys.size > 0 ? 'pb-20 lg:pb-0' : ''}`}>
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#3A1B12]">
            Nhập điểm nhanh & Tự động xếp loại theo tiêu chuẩn
          </h2>
          <p className="text-xs text-[#6B4E3D] mt-0.5 leading-relaxed">
            Phút:giây nhập <span className="font-mono">12&apos;30</span> hoặc <span className="font-mono">12:30</span> · Giây nhập <span className="font-mono">13&quot;3</span> hoặc <span className="font-mono">13.3</span> · Mét nhập <span className="font-mono">4,70</span> hoặc <span className="font-mono">4.7</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
          {/* 3-Way View Mode Toggle: Trạm 1 môn | Thẻ quân nhân | Bảng tổng hợp */}
          <div
            className="inline-flex items-center p-0.5 bg-[#E9DEC0] border border-[#DDD0B1] rounded-lg"
            role="group"
            aria-label="Kiểu hiển thị bảng điểm"
          >
            <button
              type="button"
              onClick={() => setViewMode('station')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'station'
                  ? 'bg-white text-[#7C1D1B] font-semibold shadow-xs'
                  : 'text-[#6B4E3D] hover:text-[#3A1B12]'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Trạm 1 môn</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-white text-[#3A1B12] font-semibold shadow-xs'
                  : 'text-[#6B4E3D] hover:text-[#3A1B12]'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>Thẻ quân nhân</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-[#3A1B12] font-semibold shadow-xs'
                  : 'text-[#6B4E3D] hover:text-[#3A1B12]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Bảng tổng hợp</span>
            </button>
          </div>

          {effectiveCanEdit && (
            <div className="hidden lg:flex items-center gap-3">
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
      </div>

      {/* Session Locked Read-Only Banner */}
      {isSessionLocked && currentSession && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-[#991B1B]">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Biên bản đợt &ldquo;{currentSession.title}&rdquo; đã được Chỉ huy khóa — chế độ chỉ đọc
              </p>
              <p className="mt-0.5 opacity-90">
                {currentSession.lockedBy ? `Người khóa: ${currentSession.lockedBy}. ` : ''}
                Mọi thao tác sửa điểm hoặc xóa kết quả đều bị máy chủ từ chối để bảo toàn biên bản chính thức.
              </p>
            </div>
          </div>
          {isCommander && (
            <button
              type="button"
              disabled={unlocking}
              onClick={handleUnlockSession}
              className="min-h-[38px] px-3.5 py-1.5 inline-flex items-center justify-center gap-1.5 bg-white border border-[#B91C1C] text-[#B91C1C] hover:bg-[#FEE2E2] text-xs font-semibold rounded shrink-0 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              {unlocking ? 'Đang mở khóa...' : 'Mở khóa biên bản'}
            </button>
          )}
        </div>
      )}

      {/* Offline Field Queue Status Banner */}
      {offlineQueue.length > 0 && (
        <div className="bg-[#FEF3C7] border border-[#F59E0B] rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs text-[#78350F]">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>
              Đang lưu đệm ngoại tuyến{' '}
              <strong className="font-mono tabular-nums">{offlineQueue.length}</strong> điểm chấm ngoài thao trường — hệ thống sẽ tự động đẩy lên máy chủ ngay khi có Wi-Fi LAN.
            </span>
          </div>
          <button
            type="button"
            disabled={syncingOffline}
            onClick={() => handleFlushOfflineQueue(false)}
            className="min-h-[38px] px-3.5 py-1.5 inline-flex items-center justify-center gap-1.5 bg-[#9A6700] hover:bg-[#7D5300] disabled:opacity-50 text-white text-xs font-semibold rounded shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
            {syncingOffline ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
          </button>
        </div>
      )}

      {/* Filters & Active Standard Set Info (16px inputs on mobile to prevent iOS Safari auto-zoom) */}
      <div className="bg-white border border-[#DDD0B1] rounded-lg p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#6B4E3D] mb-1">Đợt kiểm tra</label>
            <select
              value={sessionId}
              onChange={(e) => handleSessionChange(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-0 px-3 py-1.5 text-base sm:text-sm bg-white border border-[#DDD0B1] rounded-md focus:outline-none focus:border-[#7C1D1B]"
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
              className="w-full min-h-[44px] sm:min-h-0 px-3 py-1.5 text-base sm:text-sm bg-white border border-[#DDD0B1] rounded-md focus:outline-none focus:border-[#7C1D1B]"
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
              className="w-full min-h-[44px] sm:min-h-0 px-3 py-1.5 text-base sm:text-sm bg-white border border-[#DDD0B1] rounded-md focus:outline-none focus:border-[#7C1D1B]"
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
              className="w-full min-h-[44px] sm:min-h-0 px-3 py-1.5 text-base sm:text-sm bg-white border border-[#DDD0B1] rounded-md focus:outline-none focus:border-[#7C1D1B]"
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

        {/* Active Standard Set Banner + Quick Student Search */}
        <div className="pt-2.5 border-t border-[#EDE4CE] flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="text-xs text-[#6B4E3D]">
            <span>Bộ tiêu chuẩn áp dụng: </span>
            <span className="font-semibold text-[#7C1D1B]">
              {activeStandardSetName || 'Tiêu chuẩn mặc định'}
            </span>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#6B4E3D] absolute left-3 sm:left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={soldierSearch}
              onChange={(e) => setSoldierSearch(e.target.value)}
              placeholder="Tìm nhanh tên hoặc mã học viên..."
              className="w-full min-h-[44px] sm:min-h-0 pl-9 sm:pl-8 pr-9 sm:pr-7 py-1.5 sm:py-1 text-base sm:text-xs bg-[#F4ECD8] border border-[#DDD0B1] rounded-md focus:outline-none focus:bg-white focus:border-[#7C1D1B]"
            />
            {soldierSearch && (
              <button
                type="button"
                onClick={() => setSoldierSearch('')}
                className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1 text-[#6B4E3D] hover:text-[#3A1B12] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="Xóa từ khóa"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category (Tiêu chuẩn) Quick Filter Tabs (hidden in 1-exercise Station mode) */}
        {viewMode !== 'station' && (
          <div className="pt-2 border-t border-[#EDE4CE] flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[#6B4E3D] mr-1">Tiêu chuẩn:</span>
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`min-h-[36px] sm:min-h-0 px-3 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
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
                className={`min-h-[36px] sm:min-h-0 px-3 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                  categoryFilter === cat.name
                    ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                    : 'bg-white text-[#3A1B12] border-[#DDD0B1] hover:bg-[#F4ECD8]'
                }`}
              >
                {cat.name} ({cat.count})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* MODE 0: SINGLE-EXERCISE FIELD STATION MODE (Stopwatch + Tactile +1 Counter + Only-Unscored) */}
      {viewMode === 'station' && stationExercise ? (
        <div className="space-y-4">
          {/* Station Header Selector */}
          <div className="bg-white border border-[#DDD0B1] rounded-xl p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="station-ex-select"
                  className="block text-[11px] font-bold uppercase tracking-wide text-[#7C1D1B] mb-1"
                >
                  Chọn nội dung Trạm kiểm tra hiện tại
                </label>
                <select
                  id="station-ex-select"
                  value={stationExercise.id}
                  onChange={(e) => setStationExerciseId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-semibold bg-[#FFFDF8] border border-[#C9B37E] rounded-lg text-[#3A1B12] focus:outline-none focus:border-[#7C1D1B]"
                >
                  {data.exercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({getExerciseUnitLabel(ex)}) — {ex.category}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 md:self-end">
                <button
                  type="button"
                  onClick={() => setStationOnlyUnscored((v) => !v)}
                  className={`min-h-[44px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    stationOnlyUnscored
                      ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                      : 'bg-[#FBF6E8] text-[#3A1B12] border-[#DDD0B1] hover:bg-[#F4ECD8]'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  Chỉ hiện chưa chấm ({stationUnscoredIds.size})
                </button>
              </div>
            </div>

            {(() => {
              const std = findStandard(data.standards, stationExercise.id, activeStandardSetId);
              if (!std || stationExercise.unit === 'dat_khong_dat') return null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EDE4CE] text-xs font-mono tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-[#1F6B3B] font-bold">
                      Giỏi: {formatStandardThreshold(std.gioiThreshold, stationExercise.unit)}
                    </span>
                    <span className="text-[#1D5B8C] font-bold">
                      Khá: {formatStandardThreshold(std.khaThreshold, stationExercise.unit)}
                    </span>
                    <span className="text-[#9A6700] font-bold">
                      Đạt: {formatStandardThreshold(std.datThreshold, stationExercise.unit)}
                    </span>
                  </div>
                  <span className="text-[#6B4E3D]">
                    Đã chấm trạm này: {soldierRows.length - stationUnscoredIds.size}/{soldierRows.length} QN
                  </span>
                </div>
              );
            })()}
          </div>

          {/* Wall-Clock Multi-Lane Stopwatch for Timed Exercises */}
          {(stationExercise.unit === 'giay' || stationExercise.unit === 'phut_giay') && (
            <FieldStopwatchPanel
              exercise={stationExercise}
              candidates={visibleSoldiers}
              unscoredIds={stationUnscoredIds}
              disabled={!effectiveCanEdit}
              onSplitRecorded={(sId, val) => {
                updateCell(sId, stationExercise.id, {value: val, isExempt: false});
              }}
            />
          )}

          {/* Station Soldier Rows */}
          {stationFilteredRows.length === 0 ? (
            <div className="bg-white border border-[#DDD0B1] rounded-xl p-8 text-center text-sm text-[#6B4E3D]">
              {stationOnlyUnscored
                ? 'Tất cả quân nhân trong danh sách đang lọc đã hoàn thành chấm điểm ở trạm này.'
                : 'Không có quân nhân nào trong đơn vị đang chọn.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {stationFilteredRows.map(({soldier, canEditSoldier, previewMap}) => {
                const key = `${soldier.id}::${stationExercise.id}`;
                const cell = drafts[key] || {value: '', isExempt: false};
                const preview = previewMap.get(stationExercise.id)!;
                const std = findStandard(data.standards, stationExercise.id, activeStandardSetId);
                const isDirty = dirtyKeys.has(key);

                return (
                  <div
                    key={soldier.id}
                    className={`bg-white border rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isDirty ? 'border-[#C9B37E] bg-[#FFFDF4]' : 'border-[#DDD0B1]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#3A1B12] truncate">
                          {soldier.fullName}
                        </span>
                        <span className={`text-xs font-semibold shrink-0 ${GRADE_STYLE[preview.grade]}`}>
                          {GRADE_LABELS[preview.grade]}
                        </span>
                      </div>
                      <div className="text-xs text-[#6B4E3D] mt-0.5 truncate">
                        <span className="font-mono">{soldier.code}</span> · {soldier.rank} ·{' '}
                        {unitMap.get(soldier.companyId) || '—'}
                        {soldier.platoonId ? ` / ${unitMap.get(soldier.platoonId)}` : ''}
                      </div>
                    </div>

                    {cell.isExempt ? (
                      <div className="flex items-center justify-between sm:justify-end gap-2">
                        <span className="text-xs font-semibold text-[#9A6700]">Miễn / Vắng</span>
                        {canEditSoldier && (
                          <button
                            type="button"
                            onClick={() =>
                              updateCell(soldier.id, stationExercise.id, {isExempt: false})
                            }
                            className="min-h-[44px] px-3.5 text-xs font-semibold text-[#3A1B12] bg-white border border-[#DDD0B1] rounded-lg cursor-pointer"
                          >
                            Mở chấm
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 sm:w-auto w-full">
                        {stationExercise.unit === 'dat_khong_dat' ? (
                          <div className="flex-1 sm:w-52 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={!canEditSoldier}
                              onClick={() =>
                                updateCell(soldier.id, stationExercise.id, {
                                  value: cell.value === '1' ? '' : '1',
                                })
                              }
                              className={`min-h-[46px] rounded-lg border text-sm font-bold cursor-pointer disabled:opacity-45 ${
                                cell.value === '1'
                                  ? 'bg-[#1F6B3B] text-white border-[#1F6B3B]'
                                  : 'bg-white text-[#3A1B12] border-[#DDD0B1]'
                              }`}
                            >
                              Đạt
                            </button>
                            <button
                              type="button"
                              disabled={!canEditSoldier}
                              onClick={() =>
                                updateCell(soldier.id, stationExercise.id, {
                                  value: cell.value === '0' ? '' : '0',
                                })
                              }
                              className={`min-h-[46px] rounded-lg border text-sm font-bold cursor-pointer disabled:opacity-45 ${
                                cell.value === '0'
                                  ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                  : 'bg-white text-[#3A1B12] border-[#DDD0B1]'
                              }`}
                            >
                              Chưa đạt
                            </button>
                          </div>
                        ) : stationExercise.unit === 'lan' ? (
                          /* Tactile -1 / +1 Rep Counter for Pull-ups, Dips, Weightlift */
                          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
                            <button
                              type="button"
                              disabled={!canEditSoldier}
                              onClick={() => adjustCounterCell(soldier.id, stationExercise.id, -1)}
                              aria-label="Giảm 1 lần"
                              className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-lg border border-[#DDD0B1] bg-[#FBF6E8] hover:bg-[#F4ECD8] text-[#3A1B12] disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              <Minus className="w-5 h-5" />
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={cell.value}
                              disabled={!canEditSoldier}
                              onChange={(e) =>
                                updateCell(soldier.id, stationExercise.id, {value: e.target.value})
                              }
                              placeholder="0"
                              className="w-20 sm:w-20 min-h-[48px] px-2 text-center text-lg font-bold font-mono tabular-nums border border-[#DDD0B1] rounded-lg bg-white focus:outline-none focus:border-[#7C1D1B] disabled:bg-[#F4ECD8]"
                            />
                            <button
                              type="button"
                              disabled={!canEditSoldier}
                              onClick={() => adjustCounterCell(soldier.id, stationExercise.id, 1)}
                              aria-label="Tăng 1 lần"
                              className="min-h-[48px] min-w-[56px] px-3 flex items-center justify-center gap-0.5 rounded-lg bg-[#1F6B3B] hover:bg-[#16532D] text-white font-bold text-base disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              <Plus className="w-5 h-5" />
                              <span>1</span>
                            </button>
                          </div>
                        ) : (
                          <input
                            type="text"
                            inputMode={getMobileInputMode(stationExercise)}
                            enterKeyHint="next"
                            autoComplete="off"
                            value={cell.value}
                            disabled={!canEditSoldier}
                            onChange={(e) =>
                              updateCell(soldier.id, stationExercise.id, {value: e.target.value})
                            }
                            placeholder={`VD: ${getSmartPlaceholder(stationExercise, std)}`}
                            className="flex-1 sm:w-40 min-w-0 min-h-[46px] px-3 py-2 text-base font-mono tabular-nums font-semibold border border-[#DDD0B1] rounded-lg bg-white focus:outline-none focus:border-[#7C1D1B] disabled:bg-[#F4ECD8]"
                          />
                        )}

                        {canEditSoldier && (
                          <button
                            type="button"
                            onClick={() =>
                              updateCell(soldier.id, stationExercise.id, {
                                isExempt: true,
                                value: '',
                              })
                            }
                            className="min-h-[46px] px-3 text-xs font-medium text-[#6B4E3D] hover:text-[#9A6700] bg-[#FBF6E8] border border-[#DDD0B1] rounded-lg shrink-0 cursor-pointer"
                          >
                            Miễn
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="space-y-3">
          {soldierRows.length === 0 ? (
            <div className="bg-white border border-[#DDD0B1] rounded-xl p-8 text-center text-sm text-[#6B4E3D]">
              Không có quân nhân nào trong đơn vị đang chọn.
            </div>
          ) : (
            <>
              {/* Quick Prev / Next Soldier Bar for One-Handed Field Testing */}
              {soldierRows.length > 1 && expandedIndex >= 0 && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-[#DDD0B1] rounded-xl">
                  <button
                    type="button"
                    disabled={expandedIndex <= 0}
                    onClick={() => setExpandedSoldierId(soldierRows[expandedIndex - 1].soldier.id)}
                    className="min-h-[44px] px-3 inline-flex items-center gap-1 text-xs font-semibold text-[#3A1B12] bg-[#FBF6E8] border border-[#DDD0B1] rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Trước
                  </button>
                  <div className="text-center min-w-0 px-1">
                    <div className="text-xs font-semibold text-[#3A1B12] truncate">
                      {soldierRows[expandedIndex].soldier.fullName}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#6B4E3D]">
                      Quân nhân {expandedIndex + 1} / {soldierRows.length}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={expandedIndex >= soldierRows.length - 1}
                    onClick={() => setExpandedSoldierId(soldierRows[expandedIndex + 1].soldier.id)}
                    className="min-h-[44px] px-3 inline-flex items-center gap-1 text-xs font-semibold text-white bg-[#7C1D1B] hover:bg-[#5E1312] rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    Tiếp theo
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {soldierRows.map(({soldier, canEditSoldier, previewMap, overall, soldierDirtyCount}) => {
                const isExpanded = expandedSoldierId === soldier.id;
                return (
                  <div
                    key={soldier.id}
                    className={`bg-white border rounded-xl overflow-hidden transition-colors ${
                      isExpanded
                        ? 'border-[#7C1D1B] shadow-xs'
                        : 'border-[#DDD0B1]'
                    }`}
                  >
                    {/* Soldier Card Header Row (>= 60px touch target) */}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSoldierId((prev) => (prev === soldier.id ? null : soldier.id))
                      }
                      className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FBF7EC] cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#3A1B12] truncate">
                            {soldier.fullName}
                          </span>
                          {soldierDirtyCount > 0 && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#D97706] shrink-0"
                              title={`${soldierDirtyCount} ô chưa lưu`}
                            />
                          )}
                        </div>
                        <div className="text-xs text-[#6B4E3D] mt-0.5 truncate">
                          <span className="font-mono">{soldier.code}</span> · {soldier.rank} ·{' '}
                          {unitMap.get(soldier.companyId) || '—'}
                          {soldier.platoonId ? ` / ${unitMap.get(soldier.platoonId)}` : ''}
                        </div>
                        {soldier.healthCategory === 'tam_mien' && (
                          <div className="text-[11px] text-[#B91C1C] font-medium mt-0.5">
                            {HEALTH_CATEGORY_LABELS[soldier.healthCategory]}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <div className={`text-xs ${GRADE_STYLE[overall.grade]}`}>
                            {GRADE_LABELS[overall.grade]}
                          </div>
                          <div className="text-[11px] text-[#856A56] font-mono tabular-nums">
                            {overall.completedCount}/{data.exercises.length} môn
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-[#6B4E3D]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#6B4E3D]" />
                        )}
                      </div>
                    </button>

                    {/* Expanded Field Scoring Body */}
                    {isExpanded && (
                      <div className="border-t border-[#EDE4CE] divide-y divide-[#EDE4CE]">
                        {groupedVisibleExercises.map((grp) => (
                          <div key={grp.category} className="p-3.5 space-y-3">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-[#7C1D1B]">
                              {grp.category}
                            </div>

                            <div className="space-y-3">
                              {grp.exercises.map((ex) => {
                                const key = `${soldier.id}::${ex.id}`;
                                const cell = drafts[key] || {value: '', isExempt: false};
                                const preview = previewMap.get(ex.id)!;
                                const std = findStandard(data.standards, ex.id, activeStandardSetId);
                                const isDirty = dirtyKeys.has(key);
                                const hasHealthExemption =
                                  soldier.healthCategory === 'tam_mien' ||
                                  soldier.exemptExerciseIds.includes(ex.id);

                                return (
                                  <div
                                    key={ex.id}
                                    className={`p-3 rounded-lg border space-y-2 ${
                                      isDirty
                                        ? 'bg-[#FBF8EE] border-[#C9B37E]'
                                        : 'bg-[#FFFDF8] border-[#EDE4CE]'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="text-sm font-semibold text-[#3A1B12] leading-snug">
                                          {ex.name}{' '}
                                          <span className="text-xs font-normal text-[#7A5E4A]">
                                            ({getExerciseUnitLabel(ex)})
                                          </span>
                                        </div>
                                        {std && ex.unit !== 'dat_khong_dat' ? (
                                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums">
                                            <span className="text-[#1F6B3B]">
                                              G:{formatStandardThreshold(std.gioiThreshold, ex.unit)}
                                            </span>
                                            <span className="text-[#1D5B8C]">
                                              K:{formatStandardThreshold(std.khaThreshold, ex.unit)}
                                            </span>
                                            <span className="text-[#9A6700]">
                                              Đ:{formatStandardThreshold(std.datThreshold, ex.unit)}
                                            </span>
                                          </div>
                                        ) : null}
                                      </div>

                                      <span className={`text-xs shrink-0 ${GRADE_STYLE[preview.grade]}`}>
                                        {GRADE_LABELS[preview.grade]}
                                      </span>
                                    </div>

                                    {cell.isExempt ? (
                                      <div className="flex items-center justify-between gap-2 pt-1">
                                        <span className="text-xs font-medium text-[#9A6700]">
                                          Miễn kiểm tra {hasHealthExemption ? '(Theo sổ y tế)' : ''}
                                        </span>
                                        {canEditSoldier && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateCell(soldier.id, ex.id, {isExempt: false})
                                            }
                                            className="min-h-[40px] px-3 text-xs font-medium text-[#3A1B12] bg-white border border-[#DDD0B1] rounded-lg cursor-pointer"
                                          >
                                            Mở chấm điểm
                                          </button>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-2">
                                        {ex.unit === 'dat_khong_dat' ? (
                                          <div className="flex-1 grid grid-cols-2 gap-2">
                                            <button
                                              type="button"
                                              disabled={!canEditSoldier}
                                              onClick={() =>
                                                updateCell(soldier.id, ex.id, {
                                                  value: cell.value === '1' ? '' : '1',
                                                })
                                              }
                                              className={`min-h-[44px] rounded-lg border text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                                cell.value === '1'
                                                  ? 'bg-[#1F6B3B] text-white border-[#1F6B3B]'
                                                  : 'bg-white text-[#3A1B12] border-[#DDD0B1]'
                                              }`}
                                            >
                                              Đạt
                                            </button>
                                            <button
                                              type="button"
                                              disabled={!canEditSoldier}
                                              onClick={() =>
                                                updateCell(soldier.id, ex.id, {
                                                  value: cell.value === '0' ? '' : '0',
                                                })
                                              }
                                              className={`min-h-[44px] rounded-lg border text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                                                cell.value === '0'
                                                  ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                                  : 'bg-white text-[#3A1B12] border-[#DDD0B1]'
                                              }`}
                                            >
                                              Chưa đạt
                                            </button>
                                          </div>
                                        ) : (
                                          <input
                                            type="text"
                                            inputMode={getMobileInputMode(ex)}
                                            enterKeyHint="next"
                                            autoComplete="off"
                                            autoCorrect="off"
                                            spellCheck={false}
                                            value={cell.value}
                                            disabled={!canEditSoldier}
                                            onChange={(e) =>
                                              updateCell(soldier.id, ex.id, {value: e.target.value})
                                            }
                                            placeholder={`VD: ${getSmartPlaceholder(ex, std)}`}
                                            className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-base font-mono tabular-nums border border-[#DDD0B1] rounded-lg bg-white focus:outline-none focus:border-[#7C1D1B] disabled:bg-[#F4ECD8]"
                                          />
                                        )}

                                        {canEditSoldier && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateCell(soldier.id, ex.id, {
                                                isExempt: true,
                                                value: '',
                                              })
                                            }
                                            className="min-h-[44px] px-3 text-xs font-medium text-[#6B4E3D] hover:text-[#9A6700] bg-[#FBF6E8] border border-[#DDD0B1] rounded-lg shrink-0 cursor-pointer"
                                          >
                                            Miễn
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {!canEdit && (
            <div className="px-4 py-3 bg-[#F4ECD8] border border-[#DDD0B1] rounded-xl text-xs text-[#6B4E3D] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#7C1D1B] shrink-0" />
              Tài khoản Người xem ở chế độ chỉ đọc. Liên hệ Chỉ huy hoặc Cán bộ huấn luyện để cập nhật điểm.
            </div>
          )}
        </div>
      ) : (
        /* MODE 2: DESKTOP SPREADSHEET MATRIX */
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
                {soldierRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={visibleExercises.length + 3}
                      className="py-10 text-center text-sm text-[#6B4E3D]"
                    >
                      Không có quân nhân nào trong đơn vị đang chọn.
                    </td>
                  </tr>
                ) : (
                  soldierRows.map(({soldier, canEditSoldier, previewMap, overall}) => (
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
                        const preview = previewMap.get(ex.id)!;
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
                                      className="w-full px-2 py-1 text-base sm:text-xs font-medium border border-[#DDD0B1] rounded bg-white focus:outline-none focus:border-[#7C1D1B] disabled:bg-[#F4ECD8]"
                                    >
                                      <option value="">— Chọn —</option>
                                      <option value="1">Đạt</option>
                                      <option value="0">Chưa đạt</option>
                                    </select>
                                  ) : (
                                    <input
                                      type="text"
                                      inputMode={getMobileInputMode(ex)}
                                      value={cell.value}
                                      disabled={!canEditSoldier}
                                      onChange={(e) =>
                                        updateCell(soldier.id, ex.id, {value: e.target.value})
                                      }
                                      placeholder={getSmartPlaceholder(ex, std)}
                                      className="w-full px-2 py-1 text-base sm:text-xs font-mono tabular-nums border border-[#DDD0B1] rounded bg-white focus:outline-none focus:border-[#7C1D1B] disabled:bg-[#F4ECD8]"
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
                  ))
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
      )}

      {/* Thumb-Zone Compact Sticky Save Bar for Mobile / iPhone (only visible when unsaved edits exist) */}
      {effectiveCanEdit && dirtyKeys.size > 0 && (
        <div className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 border-t border-[#DDD0B1] px-4 py-2.5 pb-safe shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-semibold text-[#9A6700] tabular-nums">
              {dirtyKeys.size} kết quả chưa lưu
            </div>
            <button
              type="button"
              onClick={handleSaveBatch}
              disabled={saving}
              className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 bg-[#7C1D1B] hover:bg-[#5E1312] disabled:opacity-45 text-white text-sm font-semibold rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Đang lưu...' : 'Lưu bảng điểm'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};


