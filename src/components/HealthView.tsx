import React, {useMemo, useState} from 'react';
import {HeartPulse, Plus, X} from 'lucide-react';
import {api} from '../lib/api.ts';
import {HEALTH_CATEGORY_LABELS} from '../shared/scoring.ts';
import type {AuthUser, BootstrapSnapshot, HealthCategory} from '../shared/types.ts';

interface HealthViewProps {
  data: BootstrapSnapshot;
  currentUser: AuthUser;
  onMutated: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const HealthView: React.FC<HealthViewProps> = ({
  data,
  currentUser,
  onMutated,
  onToast,
}) => {
  const canEdit = currentUser.role === 'commander' || currentUser.role === 'officer';
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);
  const soldierMap = useMemo(() => new Map(data.soldiers.map((s) => [s.id, s])), [data.soldiers]);
  const exMap = useMemo(() => new Map(data.exercises.map((e) => [e.id, e.name])), [data.exercises]);

  const editableSoldiers = useMemo(
    () =>
      data.soldiers.filter(
        (s) =>
          currentUser.role === 'commander' ||
          !currentUser.companyId ||
          currentUser.companyId === s.companyId
      ),
    [data.soldiers, currentUser]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    soldierId: '',
    recordedDate: new Date().toISOString().slice(0, 10),
    healthCategory: 'loai_2' as HealthCategory,
    conditionTitle: '',
    exemptExerciseIds: [] as string[],
    expectedRecoveryDate: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const openModal = (preselectSoldierId?: string) => {
    const sid = preselectSoldierId || editableSoldiers[0]?.id || '';
    const soldier = soldierMap.get(sid);
    setForm({
      soldierId: sid,
      recordedDate: new Date().toISOString().slice(0, 10),
      healthCategory: soldier?.healthCategory || 'loai_2',
      conditionTitle: '',
      exemptExerciseIds: soldier?.exemptExerciseIds || [],
      expectedRecoveryDate: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const toggleExempt = (exId: string) => {
    setForm((prev) => ({
      ...prev,
      exemptExerciseIds: prev.exemptExerciseIds.includes(exId)
        ? prev.exemptExerciseIds.filter((id) => id !== exId)
        : [...prev.exemptExerciseIds, exId],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createHealthLog(form);
      setModalOpen(false);
      await onMutated();
      onToast('Đã cập nhật sổ sức khỏe và đồng bộ miễn giảm vào bảng nhập điểm');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu ghi nhận sức khỏe');
    } finally {
      setSaving(false);
    }
  };

  const trackedSoldiers = useMemo(
    () =>
      data.soldiers.filter(
        (s) => s.healthCategory !== 'loai_1' || s.exemptExerciseIds.length > 0
      ),
    [data.soldiers]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#172119]">
            Theo dõi sức khỏe & Miễn giảm kiểm tra
          </h2>
          <p className="text-xs text-[#556358] mt-0.5">
            Ghi nhận chấn thương, phân loại sức khỏe và danh mục bài kiểm tra tạm miễn tự động đồng bộ sang bảng chấm điểm
          </p>
        </div>

        {canEdit && (
          <button
            onClick={() => openModal()}
            disabled={editableSoldiers.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#2D5234] hover:bg-[#224028] disabled:opacity-50 text-white text-sm font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Ghi nhận tình trạng sức khỏe
          </button>
        )}
      </div>

      {/* Health Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {(['loai_1', 'loai_2', 'loai_3', 'tam_mien'] as HealthCategory[]).map((cat) => {
          const count = data.soldiers.filter((s) => s.healthCategory === cat).length;
          return (
            <div key={cat} className="bg-white border border-[#DFE4DC] rounded-lg p-4">
              <p className="text-xs text-[#556358]">{HEALTH_CATEGORY_LABELS[cat]}</p>
              <p
                className={`mt-1.5 font-mono tabular-nums text-2xl font-semibold ${
                  cat === 'tam_mien'
                    ? 'text-[#B91C1C]'
                    : cat === 'loai_1'
                      ? 'text-[#1F6B3B]'
                      : 'text-[#172119]'
                }`}
              >
                {count}
              </p>
            </div>
          );
        })}
      </div>

      {/* Currently Tracked / Exempted Soldiers */}
      <div className="bg-white border border-[#DFE4DC] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DFE4DC]">
          <h3 className="font-display text-base font-bold text-[#172119]">
            Danh sách quân nhân đang theo dõi y tế / miễn bài thi
          </h3>
        </div>
        {trackedSoldiers.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#556358]">
            Hiện tại 100% quân nhân có sức khỏe Loại 1, không có trường hợp miễn giảm bài thi.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F7F4] border-b border-[#DFE4DC] text-xs font-semibold text-[#556358]">
                  <th className="py-2.5 px-4">Quân nhân</th>
                  <th className="py-2.5 px-4">Đơn vị</th>
                  <th className="py-2.5 px-4">Phân loại</th>
                  <th className="py-2.5 px-4">Nội dung tạm miễn</th>
                  <th className="py-2.5 px-4">Tình trạng hiện tại</th>
                  {canEdit && <th className="py-2.5 px-4 text-right">Cập nhật</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1EC] text-sm">
                {trackedSoldiers.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FAFBF9]">
                    <td className="py-2.5 px-4">
                      <span className="font-medium text-[#172119]">{s.fullName}</span>
                      <span className="text-xs text-[#556358] ml-2">· {s.rank}</span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#556358]">
                      {unitMap.get(s.companyId) || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium">
                      <span className={s.healthCategory === 'tam_mien' ? 'text-[#B91C1C]' : 'text-[#9A6700]'}>
                        {HEALTH_CATEGORY_LABELS[s.healthCategory]}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#172119]">
                      {s.exemptExerciseIds.length > 0
                        ? s.exemptExerciseIds.map((id) => exMap.get(id) || id).join(', ')
                        : 'Không miễn bài'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#556358] max-w-xs truncate">
                      {s.healthNote || '—'}
                    </td>
                    {canEdit && (
                      <td className="py-2.5 px-4 text-right">
                        <button
                          onClick={() => openModal(s.id)}
                          className="text-xs font-medium text-[#2D5234] hover:underline cursor-pointer"
                        >
                          Cập nhật phục hồi
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Chronological Health Log History */}
      <div className="bg-white border border-[#DFE4DC] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DFE4DC] flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-[#172119]">
            Nhật ký theo dõi Quân y & Thể lực
          </h3>
          <span className="text-xs font-mono tabular-nums text-[#556358]">
            {data.healthLogs.length} bản ghi
          </span>
        </div>

        {data.healthLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#556358]">
            <HeartPulse className="w-7 h-7 text-[#556358] mx-auto mb-2" />
            Chưa có nhật ký ghi nhận sức khỏe nào.
          </div>
        ) : (
          <div className="divide-y divide-[#EEF1EC]">
            {data.healthLogs.map((log) => {
              const soldier = soldierMap.get(log.soldierId);
              return (
                <div key={log.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-[#172119]">
                        {soldier ? `${soldier.rank} ${soldier.fullName}` : log.soldierId}
                      </span>
                      <span className="text-xs text-[#556358]">·</span>
                      <span className="text-xs font-medium text-[#9A6700]">
                        {HEALTH_CATEGORY_LABELS[log.healthCategory]}
                      </span>
                    </div>
                    <p className="text-sm text-[#172119]">{log.conditionTitle}</p>
                    {log.notes && <p className="text-xs text-[#556358]">{log.notes}</p>}
                    {log.exemptExerciseIds.length > 0 && (
                      <p className="text-xs text-[#556358]">
                        Tạm miễn: {log.exemptExerciseIds.map((id) => exMap.get(id) || id).join(', ')}
                      </p>
                    )}
                  </div>
                  <div className="text-xs text-[#556358] sm:text-right shrink-0 space-y-0.5">
                    <div className="font-mono tabular-nums">Ngày ghi: {log.recordedDate}</div>
                    {log.expectedRecoveryDate && (
                      <div className="font-mono tabular-nums text-[#2D5234]">
                        Dự kiến tái KT: {log.expectedRecoveryDate}
                      </div>
                    )}
                    <div>Người ghi: {log.recordedBy}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Health Log Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DFE4DC] rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EC]">
              <h3 className="font-display text-lg font-bold text-[#172119]">
                Cập nhật tình trạng sức khỏe quân nhân
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 text-[#556358] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Quân nhân</label>
                <select
                  value={form.soldierId}
                  onChange={(e) => setForm({...form, soldierId: e.target.value})}
                  className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                  required
                >
                  {editableSoldiers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.rank} {s.fullName} ({unitMap.get(s.companyId)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Phân loại sức khỏe mới</label>
                  <select
                    value={form.healthCategory}
                    onChange={(e) => setForm({...form, healthCategory: e.target.value as HealthCategory})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                  >
                    {Object.entries(HEALTH_CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Ngày ghi nhận</label>
                  <input
                    type="date"
                    value={form.recordedDate}
                    onChange={(e) => setForm({...form, recordedDate: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DFE4DC] rounded"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Tình trạng / Chẩn đoán</label>
                <input
                  type="text"
                  value={form.conditionTitle}
                  onChange={(e) => setForm({...form, conditionTitle: e.target.value})}
                  placeholder="VD: Căng cơ cổ chân trái, hoặc Đã phục hồi đủ điều kiện kiểm tra"
                  className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1.5">
                  Đánh dấu các bài kiểm tra tạm miễn (bỏ chọn hết nếu đã bình phục)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {data.exercises.map((ex) => (
                    <label
                      key={ex.id}
                      className="flex items-center gap-2 text-xs text-[#172119] p-2 border border-[#EEF1EC] rounded cursor-pointer hover:bg-[#F6F7F4]"
                    >
                      <input
                        type="checkbox"
                        checked={form.exemptExerciseIds.includes(ex.id)}
                        onChange={() => toggleExempt(ex.id)}
                        className="accent-[#2D5234]"
                      />
                      <span>{ex.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">
                  Ngày dự kiến tái kiểm tra (nếu có)
                </label>
                <input
                  type="date"
                  value={form.expectedRecoveryDate}
                  onChange={(e) => setForm({...form, expectedRecoveryDate: e.target.value})}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-[#DFE4DC] rounded"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Chỉ định / Ghi chú Quân y</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({...form, notes: e.target.value})}
                  className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                />
              </div>

              <div className="pt-3 border-t border-[#EEF1EC] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#556358] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-[#2D5234] hover:bg-[#224028] text-white text-sm font-medium rounded cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu sổ sức khỏe'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
