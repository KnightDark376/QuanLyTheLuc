import React, {useEffect, useRef, useState} from 'react';
import {Flag, Pause, Play, RotateCcw, Timer, UserPlus, X} from 'lucide-react';
import type {Exercise, Soldier} from '../shared/types.ts';

interface FieldStopwatchPanelProps {
  exercise: Exercise;
  candidates: Soldier[];
  unscoredIds: Set<string>;
  disabled: boolean;
  onSplitRecorded: (soldierId: string, formattedValue: string) => void;
}

function formatClockDisplay(ms: number, isMinuteMode: boolean): string {
  const safeMs = Math.max(0, ms);
  const totalTenths = Math.floor(safeMs / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (isMinuteMode) {
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${String(totalSec).padStart(2, '0')}.${tenths}s`;
}

function formatResultForExercise(ms: number, exercise: Exercise): string {
  const secFloat = Math.max(0.1, ms / 1000);
  if (exercise.unit === 'phut_giay') {
    const roundedSec = Math.round(secFloat);
    const mins = Math.floor(roundedSec / 60);
    const secs = roundedSec % 60;
    return `${mins}'${String(secs).padStart(2, '0')}`;
  }
  return secFloat.toFixed(1).replace('.', '"');
}

export const FieldStopwatchPanel: React.FC<FieldStopwatchPanelProps> = ({
  exercise,
  candidates,
  unscoredIds,
  disabled,
  onSplitRecorded,
}) => {
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [heatIds, setHeatIds] = useState<string[]>([]);
  const [splits, setSplits] = useState<Record<string, string>>({});
  const [pickerOpen, setPickerOpen] = useState(false);

  // Wall-clock start timestamp keeps accuracy even if iPhone screen locks mid-run
  const startEpochRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const tick = () => {
      setElapsedMs(Date.now() - startEpochRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    const onWake = () => {
      if (document.visibilityState === 'visible') {
        setElapsedMs(Date.now() - startEpochRef.current);
      }
    };
    document.addEventListener('visibilitychange', onWake);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [running]);

  // Reset splits when exercise switches
  useEffect(() => {
    setRunning(false);
    setElapsedMs(0);
    setSplits({});
  }, [exercise.id]);

  const handleStartPause = () => {
    if (disabled) return;
    if (running) {
      setElapsedMs(Date.now() - startEpochRef.current);
      setRunning(false);
    } else {
      startEpochRef.current = Date.now() - elapsedMs;
      setRunning(true);
      try {
        navigator.vibrate?.(15);
      } catch {
        // ignore
      }
    }
  };

  const handleReset = () => {
    setRunning(false);
    setElapsedMs(0);
    setSplits({});
  };

  const handleAutoPickHeat = (count: number) => {
    const preferred = candidates.filter((s) => unscoredIds.has(s.id));
    const pool = preferred.length > 0 ? preferred : candidates;
    setHeatIds(pool.slice(0, count).map((s) => s.id));
    setSplits({});
    setPickerOpen(false);
  };

  const toggleRunner = (id: string) => {
    setHeatIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 8) return prev;
      return [...prev, id];
    });
  };

  const handleRecordSplit = (soldierId: string) => {
    if (disabled) return;
    const nowMs = running ? Date.now() - startEpochRef.current : elapsedMs;
    if (nowMs <= 0) return;
    const formatted = formatResultForExercise(nowMs, exercise);
    setSplits((prev) => ({...prev, [soldierId]: formatted}));
    onSplitRecorded(soldierId, formatted);
    try {
      navigator.vibrate?.(20);
    } catch {
      // ignore
    }
  };

  const candidateMap = new Map(candidates.map((s) => [s.id, s]));
  const heatSoldiers = heatIds
    .map((id) => candidateMap.get(id))
    .filter((s): s is Soldier => Boolean(s));

  const isMinuteMode = exercise.unit === 'phut_giay';

  return (
    <div className="bg-[#FFFDF8] border border-[#C9B37E] rounded-xl p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EDE4CE]">
        <div className="flex items-center gap-2">
          <Timer className="w-4 h-4 text-[#7C1D1B]" />
          <div>
            <h4 className="font-display text-sm font-bold text-[#3A1B12]">
              Đồng hồ bấm giờ tốp chạy — {exercise.name}
            </h4>
            <p className="text-[11px] text-[#6B4E3D]">
              Giữ chính xác ngay cả khi khóa màn hình iPhone · Bấm <strong>Chốt giờ</strong> để tự điền vào bảng điểm
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleAutoPickHeat(4)}
            className="min-h-[36px] px-2.5 py-1 text-xs font-medium bg-white border border-[#DDD0B1] hover:bg-[#F4ECD8] text-[#3A1B12] rounded-md cursor-pointer disabled:opacity-45"
          >
            Chọn nhanh 4 người
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setPickerOpen((v) => !v)}
            className="min-h-[36px] px-2.5 py-1 text-xs font-medium bg-white border border-[#C9B37E] hover:bg-[#F4ECD8] text-[#7C1D1B] rounded-md inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Chọn tốp ({heatSoldiers.length}/8)
          </button>
        </div>
      </div>

      {/* Main Clock Display + Big Field Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#DDD0B1] rounded-lg p-3.5">
        <div className="text-center sm:text-left">
          <div className="text-[11px] uppercase tracking-wider text-[#6B4E3D] font-semibold">
            {running ? 'Đang chạy bấm giờ' : elapsedMs > 0 ? 'Đang tạm dừng' : 'Sẵn sàng xuất phát'}
          </div>
          <div className="font-mono tabular-nums text-3xl sm:text-4xl font-bold text-[#3A1B12] tracking-tight mt-0.5">
            {formatClockDisplay(elapsedMs, isMinuteMode)}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={handleStartPause}
            className={`min-h-[48px] px-5 inline-flex items-center justify-center gap-2 text-sm font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-45 ${
              running
                ? 'bg-[#9A6700] hover:bg-[#7D5300] text-white'
                : 'bg-[#1F6B3B] hover:bg-[#16532D] text-white'
            }`}
          >
            {running ? (
              <>
                <Pause className="w-4 h-4" />
                Tạm dừng
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                {elapsedMs > 0 ? 'Tiếp tục' : 'Bắt đầu'}
              </>
            )}
          </button>

          <button
            type="button"
            disabled={disabled || (elapsedMs === 0 && Object.keys(splits).length === 0)}
            onClick={handleReset}
            className="min-h-[48px] px-4 inline-flex items-center justify-center gap-1.5 text-sm font-semibold bg-white border border-[#DDD0B1] hover:bg-[#F4ECD8] text-[#3A1B12] rounded-lg disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Lượt mới
          </button>
        </div>
      </div>

      {/* Runner Picker Dropdown */}
      {pickerOpen && (
        <div className="bg-white border border-[#DDD0B1] rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#3A1B12]">
              Chọn tối đa 8 quân nhân trong lượt chạy này:
            </span>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="text-[#6B4E3D] hover:text-[#3A1B12] p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
            {candidates.map((s) => {
              const checked = heatIds.includes(s.id);
              const isUnscored = unscoredIds.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleRunner(s.id)}
                  className={`min-h-[40px] px-2.5 py-1.5 text-left text-xs rounded border flex items-center justify-between gap-2 cursor-pointer ${
                    checked
                      ? 'bg-[#7C1D1B] text-white border-[#7C1D1B]'
                      : 'bg-[#FFFDF8] text-[#3A1B12] border-[#EDE4CE] hover:bg-[#F4ECD8]'
                  }`}
                >
                  <span className="truncate font-medium">
                    <span className="font-mono opacity-80 mr-1">{s.code}</span>
                    {s.fullName}
                  </span>
                  {isUnscored && (
                    <span
                      className={`text-[10px] shrink-0 ${
                        checked ? 'text-[#F5D67B]' : 'text-[#9A6700]'
                      }`}
                    >
                      Chưa chấm
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Heat Lanes */}
      {heatSoldiers.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {heatSoldiers.map((s, idx) => {
            const recorded = splits[s.id];
            return (
              <div
                key={s.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border ${
                  recorded
                    ? 'bg-[#F0FDF4] border-[#86EFAC]'
                    : 'bg-white border-[#DDD0B1]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#3A1B12] truncate">
                    Đường {idx + 1}: {s.fullName}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#6B4E3D]">
                    {recorded ? (
                      <span className="text-[#1F6B3B] font-bold">Đã chốt: {recorded}</span>
                    ) : (
                      <span>{s.code} · {s.rank}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={disabled || (elapsedMs === 0 && !running)}
                  onClick={() => handleRecordSplit(s.id)}
                  className={`min-h-[44px] px-3.5 inline-flex items-center gap-1.5 text-xs font-bold rounded-lg shrink-0 transition-colors cursor-pointer disabled:opacity-40 ${
                    recorded
                      ? 'bg-white border border-[#1F6B3B] text-[#1F6B3B] hover:bg-[#DCFCE7]'
                      : 'bg-[#7C1D1B] hover:bg-[#5E1312] text-white'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {recorded ? 'Chốt lại' : 'Chốt giờ'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
