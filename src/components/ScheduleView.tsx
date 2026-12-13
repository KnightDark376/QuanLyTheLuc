import React, {useMemo, useState} from 'react';
import {Calendar, ClipboardEdit, Lock, Plus, Trash2, Unlock, X} from 'lucide-react';
import {api} from '../lib/api.ts';
import {
  computePeriodicMonthlyOrdinals,
  evaluateOverallSoldierGrade,
  formatDateVi,
  predictPeriodicRoundForDraft,
} from '../shared/scoring.ts';
import type {AuthUser, BootstrapSnapshot, SessionStatus, TestSession} from '../shared/types.ts';

interface ScheduleViewProps {
  data: BootstrapSnapshot;
  currentUser: AuthUser;
  onMutated: () => Promise<void>;
  onOpenScoring: (sessionId?: string) => void;
  onToast: (msg: string) => void;
}

const SESSION_TYPE_LABELS: Record<TestSession['sessionType'], string> = {
  dinh_ky: 'Định kỳ hàng tháng',
  dot_xuat: 'Đột xuất',
  tong_kiem_tra: 'Tổng kiểm tra năm',
};

const STATUS_LABELS: Record<SessionStatus, string> = {
  scheduled: 'Sắp diễn ra',
  active: 'Đang kiểm tra',
  completed: 'Đã hoàn thành',
};

const STATUS_COLORS: Record<SessionStatus, string> = {
  scheduled: 'text-[#9A6700] font-medium',
  active: 'text-[#1F6B3B] font-semibold',
  completed: 'text-[#6B4E3D] font-medium',
};

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  data,
  currentUser,
  onMutated,
  onOpenScoring,
  onToast,
}) => {
  const canEdit = currentUser.role === 'commander' || currentUser.role === 'officer';
  const isCommander = currentUser.role === 'commander';
  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);
  const standardSets = useMemo(() => data.standardSets || [], [data.standardSets]);
  const standardSetMap = useMemo(
    () => new Map(standardSets.map((s) => [s.id, s.name])),
    [standardSets]
  );
  const defaultStandardSetId = useMemo(
    () => standardSets.find((s) => s.isDefault)?.id || standardSets[0]?.id || '',
    [standardSets]
  );

  // Automatic monthly round ordinals (Lần 1, Lần 2, ...) strictly derived from session date
  const periodicOrdinals = useMemo(
    () => computePeriodicMonthlyOrdinals(data.sessions),
    [data.sessions]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TestSession | null>(null);
  const [form, setForm] = useState({
    title: '',
    sessionType: 'dinh_ky' as TestSession['sessionType'],
    date: new Date().toISOString().slice(0, 10),
    location: 'Thao trường tổng hợp đơn vị',
    status: 'scheduled' as SessionStatus,
    unitScope: 'all',
    standardSetId: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditing(null);
    setForm({
      title: '',
      sessionType: 'dinh_ky',
      date: today,
      location: 'Thao trường tổng hợp đơn vị',
      status: 'scheduled',
      unitScope: 'all',
      standardSetId: defaultStandardSetId,
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (ses: TestSession) => {
    setEditing(ses);
    setForm({
      title: ses.title,
      sessionType: ses.sessionType,
      date: ses.date,
      location: ses.location,
      status: ses.status,
      unitScope: ses.unitScope,
      standardSetId: ses.standardSetId || defaultStandardSetId,
      notes: ses.notes,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.updateSession(editing.id, form);
        onToast(`Đã cập nhật đợt kiểm tra: ${form.title}`);
      } else {
        await api.createSession(form);
        onToast(`Đã lên lịch đợt kiểm tra: ${form.title}`);
      }
      setModalOpen(false);
      await onMutated();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lưu đợt kiểm tra thất bại');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (ses: TestSession, nextStatus: SessionStatus) => {
    try {
      await api.updateSession(ses.id, {...ses, status: nextStatus});
      await onMutated();
      onToast(`Đã chuyển trạng thái "${ses.title}" sang ${STATUS_LABELS[nextStatus]}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể đổi trạng thái');
    }
  };

  const handleDelete = async (ses: TestSession) => {
    try {
      await api.deleteSession(ses.id);
      await onMutated();
      onToast(`Đã xóa đợt kiểm tra "${ses.title}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xóa đợt kiểm tra');
    }
  };

  const handleToggleLock = async (ses: TestSession) => {
    if (!isCommander) return;
    const nextLocked = !ses.isLocked;
    try {
      await api.setSessionLock(ses.id, nextLocked);
      await onMutated();
      onToast(
        nextLocked
          ? `Đã khóa biên bản đợt "${ses.title}" — chống sửa nhầm từ mọi thiết bị LAN.`
          : `Đã mở khóa biên bản đợt "${ses.title}".`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái khóa biên bản');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#3A1B12]">
            Lịch kiểm tra thể lực định kỳ & đột xuất
          </h2>
          <p className="text-xs text-[#6B4E3D] mt-0.5">
            Theo dõi tiến độ quân số tham gia và kết quả từng đợt kiểm tra toàn đơn vị
          </p>
        </div>

        {canEdit && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-sm font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tạo đợt kiểm tra
          </button>
        )}
      </div>

      {data.sessions.length === 0 ? (
        <div className="bg-white border border-[#DDD0B1] rounded-lg p-10 text-center">
          <Calendar className="w-9 h-9 text-[#7C1D1B] mx-auto" />
          <p className="mt-3 text-sm text-[#6B4E3D]">Chưa có lịch kiểm tra thể lực nào.</p>
          {canEdit && (
            <button
              onClick={openCreate}
              className="mt-4 px-4 py-2 bg-[#7C1D1B] text-white text-sm font-medium rounded cursor-pointer"
            >
              Lập kế hoạch đợt đầu tiên
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-xs font-semibold text-[#6B4E3D]">
                  <th className="py-3 px-4">Đợt kiểm tra</th>
                  <th className="py-3 px-4">Ngày tổ chức</th>
                  <th className="py-3 px-4">Phạm vi</th>
                  <th className="py-3 px-4 text-right">Quân số chấm điểm</th>
                  <th className="py-3 px-4 text-right">Tỷ lệ Đạt</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE4CE] text-sm">
                {data.sessions.map((ses) => {
                  const periodicInfo =
                    ses.sessionType === 'dinh_ky' ? periodicOrdinals.get(ses.id) : undefined;
                  const targetSoldiers =
                    ses.unitScope === 'all'
                      ? data.soldiers
                      : data.soldiers.filter((s) => s.companyId === ses.unitScope);
                  const sesResults = data.results.filter((r) => r.sessionId === ses.id);
                  let tested = 0;
                  let passed = 0;
                  for (const s of targetSoldiers) {
                    const ev = evaluateOverallSoldierGrade(
                      s,
                      sesResults.filter((r) => r.soldierId === s.id),
                      data.exercises
                    );
                    if (['gioi', 'kha', 'dat', 'khong_dat'].includes(ev.grade)) {
                      tested++;
                      if (ev.grade !== 'khong_dat') passed++;
                    }
                  }
                  const passPct = tested > 0 ? Math.round((passed / tested) * 1000) / 10 : null;

                  return (
                    <tr key={ses.id} className="hover:bg-[#FBF7EC]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#3A1B12]">{ses.title}</span>
                          {ses.isLocked && (
                            <span
                              title={
                                ses.lockedBy
                                  ? `Đã khóa biên bản bởi ${ses.lockedBy}`
                                  : 'Biên bản đã được Chỉ huy khóa'
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7C1D1B]"
                            >
                              <Lock className="w-3 h-3" />
                              Đã khóa
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#6B4E3D] mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span
                            className={
                              periodicInfo ? 'font-semibold text-[#7C1D1B]' : 'font-medium text-[#6B4E3D]'
                            }
                          >
                            {periodicInfo ? periodicInfo.fullLabel : SESSION_TYPE_LABELS[ses.sessionType]}
                          </span>
                          {ses.location && <span>· {ses.location}</span>}
                          {standardSetMap.get(ses.standardSetId) && (
                            <span>· {standardSetMap.get(ses.standardSetId)}</span>
                          )}
                          {ses.isLocked && ses.lockedBy && (
                            <span>· Khóa bởi: {ses.lockedBy}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#3A1B12] whitespace-nowrap">
                        {formatDateVi(ses.date)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#6B4E3D]">
                        {ses.unitScope === 'all' ? 'Toàn đơn vị' : unitMap.get(ses.unitScope) || 'Đơn vị'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#3A1B12]">
                        {tested}/{targetSoldiers.length}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold">
                        {passPct === null ? (
                          <span className="text-[#869288]">—</span>
                        ) : (
                          <span className={passPct >= data.settings.passRateTarget ? 'text-[#1F6B3B]' : 'text-[#B91C1C]'}>
                            {passPct.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {canEdit && !ses.isLocked ? (
                          <select
                            value={ses.status}
                            onChange={(e) => handleQuickStatus(ses, e.target.value as SessionStatus)}
                            className={`text-xs bg-transparent border border-[#DDD0B1] rounded px-2 py-1 focus:outline-none focus:border-[#7C1D1B] ${STATUS_COLORS[ses.status]}`}
                          >
                            <option value="scheduled">Sắp diễn ra</option>
                            <option value="active">Đang kiểm tra</option>
                            <option value="completed">Đã hoàn thành</option>
                          </select>
                        ) : (
                          <span className={STATUS_COLORS[ses.status]}>
                            {STATUS_LABELS[ses.status]}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5">
                        <button
                          onClick={() => onOpenScoring(ses.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#7C1D1B] hover:underline cursor-pointer"
                        >
                          <ClipboardEdit className="w-3.5 h-3.5" />
                          Bảng điểm
                        </button>
                        {isCommander && (
                          <button
                            type="button"
                            onClick={() => handleToggleLock(ses)}
                            className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer ${
                              ses.isLocked
                                ? 'text-[#1F6B3B] hover:underline'
                                : 'text-[#9A6700] hover:underline'
                            }`}
                            title={
                              ses.isLocked
                                ? 'Mở khóa biên bản đợt kiểm tra'
                                : 'Khóa biên bản chốt kết quả chính thức'
                            }
                          >
                            {ses.isLocked ? (
                              <>
                                <Unlock className="w-3.5 h-3.5" />
                                Mở khóa
                              </>
                            ) : (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                Khóa biên bản
                              </>
                            )}
                          </button>
                        )}
                        {canEdit && !ses.isLocked && (
                          <button
                            onClick={() => openEdit(ses)}
                            className="text-xs text-[#6B4E3D] hover:text-[#3A1B12] cursor-pointer"
                          >
                            Sửa
                          </button>
                        )}
                        {isCommander && !ses.isLocked && (
                          <button
                            onClick={() => handleDelete(ses)}
                            className="p-1 text-[#6B4E3D] hover:text-[#B91C1C] align-middle cursor-pointer"
                            title="Xóa đợt kiểm tra"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DDD0B1] rounded-lg w-full max-w-lg max-h-[92vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#EDE4CE]">
              <h3 className="font-display text-lg font-bold text-[#3A1B12]">
                {editing ? 'Chỉnh sửa đợt kiểm tra' : 'Lập kế hoạch đợt kiểm tra mới'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 text-[#6B4E3D] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3A1B12] mb-1">Tên đợt kiểm tra</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({...form, title: e.target.value})}
                  placeholder={
                    form.sessionType === 'dinh_ky' && form.date
                      ? predictPeriodicRoundForDraft(data.sessions, form.date, editing?.id).suggestedTitle
                      : 'Ví dụ: Kiểm tra Thể lực Đột xuất / Tổng kiểm tra năm'
                  }
                  className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Loại đợt kiểm tra</label>
                  <select
                    value={form.sessionType}
                    onChange={(e) =>
                      setForm({...form, sessionType: e.target.value as TestSession['sessionType']})
                    }
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
                  >
                    <option value="dinh_ky">Định kỳ hàng tháng</option>
                    <option value="tong_kiem_tra">Tổng kiểm tra năm</option>
                    <option value="dot_xuat">Đột xuất</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Ngày tổ chức</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({...form, date: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DDD0B1] rounded"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Phạm vi đơn vị</label>
                  <select
                    value={form.unitScope}
                    onChange={(e) => setForm({...form, unitScope: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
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
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Trạng thái</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({...form, status: e.target.value as SessionStatus})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
                  >
                    <option value="scheduled">Sắp diễn ra</option>
                    <option value="active">Đang kiểm tra</option>
                    <option value="completed">Đã hoàn thành</option>
                  </select>
                </div>
              </div>

              {standardSets.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">
                    Bộ tiêu chuẩn áp dụng
                  </label>
                  <select
                    value={form.standardSetId || defaultStandardSetId}
                    onChange={(e) => setForm({...form, standardSetId: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
                  >
                    {standardSets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#3A1B12] mb-1">Địa điểm</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({...form, location: e.target.value})}
                  className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3A1B12] mb-1">Ghi chú tổ chức</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({...form, notes: e.target.value})}
                  className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                />
              </div>

              <div className="pt-3 border-t border-[#EDE4CE] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#6B4E3D] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-sm font-medium rounded cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu lịch kiểm tra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

