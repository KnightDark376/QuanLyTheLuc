import React, {useMemo, useState} from 'react';
import {Calendar, ClipboardEdit, Plus, Trash2, X} from 'lucide-react';
import {api} from '../lib/api.ts';
import {evaluateOverallSoldierGrade} from '../shared/scoring.ts';
import type {AuthUser, BootstrapSnapshot, SessionStatus, TestSession} from '../shared/types.ts';

interface ScheduleViewProps {
  data: BootstrapSnapshot;
  currentUser: AuthUser;
  onMutated: () => Promise<void>;
  onOpenScoring: () => void;
  onToast: (msg: string) => void;
}

const SESSION_TYPE_LABELS: Record<TestSession['sessionType'], string> = {
  dinh_ky: 'Định kỳ',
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
  completed: 'text-[#556358] font-medium',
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

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TestSession | null>(null);
  const [form, setForm] = useState({
    title: '',
    sessionType: 'dinh_ky' as TestSession['sessionType'],
    date: new Date().toISOString().slice(0, 10),
    location: 'Thao trường tổng hợp đơn vị',
    status: 'scheduled' as SessionStatus,
    unitScope: 'all',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      sessionType: 'dinh_ky',
      date: new Date().toISOString().slice(0, 10),
      location: 'Thao trường tổng hợp đơn vị',
      status: 'scheduled',
      unitScope: 'all',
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#172119]">
            Lịch kiểm tra thể lực định kỳ & đột xuất
          </h2>
          <p className="text-xs text-[#556358] mt-0.5">
            Theo dõi tiến độ quân số tham gia và kết quả từng đợt kiểm tra toàn đơn vị
          </p>
        </div>

        {canEdit && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#2D5234] hover:bg-[#224028] text-white text-sm font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tạo đợt kiểm tra
          </button>
        )}
      </div>

      {data.sessions.length === 0 ? (
        <div className="bg-white border border-[#DFE4DC] rounded-lg p-10 text-center">
          <Calendar className="w-9 h-9 text-[#2D5234] mx-auto" />
          <p className="mt-3 text-sm text-[#556358]">Chưa có lịch kiểm tra thể lực nào.</p>
          {canEdit && (
            <button
              onClick={openCreate}
              className="mt-4 px-4 py-2 bg-[#2D5234] text-white text-sm font-medium rounded cursor-pointer"
            >
              Lập kế hoạch đợt đầu tiên
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#DFE4DC] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F7F4] border-b border-[#DFE4DC] text-xs font-semibold text-[#556358]">
                  <th className="py-3 px-4">Đợt kiểm tra</th>
                  <th className="py-3 px-4">Ngày tổ chức</th>
                  <th className="py-3 px-4">Phạm vi</th>
                  <th className="py-3 px-4 text-right">Quân số chấm điểm</th>
                  <th className="py-3 px-4 text-right">Tỷ lệ Đạt</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1EC] text-sm">
                {data.sessions.map((ses) => {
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
                    <tr key={ses.id} className="hover:bg-[#FAFBF9]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#172119]">{ses.title}</div>
                        <div className="text-xs text-[#556358] mt-0.5">
                          {SESSION_TYPE_LABELS[ses.sessionType]}
                          {ses.location ? ` · ${ses.location}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#172119] whitespace-nowrap">
                        {ses.date}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#556358]">
                        {ses.unitScope === 'all' ? 'Toàn đơn vị' : unitMap.get(ses.unitScope) || 'Đơn vị'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#172119]">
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
                        {canEdit ? (
                          <select
                            value={ses.status}
                            onChange={(e) => handleQuickStatus(ses, e.target.value as SessionStatus)}
                            className={`text-xs bg-transparent border border-[#DFE4DC] rounded px-2 py-1 focus:outline-none focus:border-[#2D5234] ${STATUS_COLORS[ses.status]}`}
                          >
                            <option value="scheduled">Sắp diễn ra</option>
                            <option value="active">Đang kiểm tra</option>
                            <option value="completed">Đã hoàn thành</option>
                          </select>
                        ) : (
                          <span className={STATUS_COLORS[ses.status]}>{STATUS_LABELS[ses.status]}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <button
                          onClick={onOpenScoring}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2D5234] hover:underline cursor-pointer"
                        >
                          <ClipboardEdit className="w-3.5 h-3.5" />
                          Bảng điểm
                        </button>
                        {canEdit && (
                          <button
                            onClick={() => openEdit(ses)}
                            className="text-xs text-[#556358] hover:text-[#172119] cursor-pointer"
                          >
                            Sửa
                          </button>
                        )}
                        {isCommander && (
                          <button
                            onClick={() => handleDelete(ses)}
                            className="p-1 text-[#556358] hover:text-[#B91C1C] align-middle cursor-pointer"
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
          <div className="bg-white border border-[#DFE4DC] rounded-lg w-full max-w-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EC]">
              <h3 className="font-display text-lg font-bold text-[#172119]">
                {editing ? 'Chỉnh sửa đợt kiểm tra' : 'Lập kế hoạch đợt kiểm tra mới'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1 text-[#556358] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Tên đợt kiểm tra</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({...form, title: e.target.value})}
                  placeholder="Ví dụ: Kiểm tra Thể lực Quý I/2027"
                  className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Loại đợt kiểm tra</label>
                  <select
                    value={form.sessionType}
                    onChange={(e) =>
                      setForm({...form, sessionType: e.target.value as TestSession['sessionType']})
                    }
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                  >
                    <option value="dinh_ky">Định kỳ</option>
                    <option value="tong_kiem_tra">Tổng kiểm tra năm</option>
                    <option value="dot_xuat">Đột xuất</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Ngày tổ chức</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({...form, date: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DFE4DC] rounded"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Phạm vi đơn vị</label>
                  <select
                    value={form.unitScope}
                    onChange={(e) => setForm({...form, unitScope: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                  >
                    <option value="all">Toàn Tiểu đoàn</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Trạng thái</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({...form, status: e.target.value as SessionStatus})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                  >
                    <option value="scheduled">Sắp diễn ra</option>
                    <option value="active">Đang kiểm tra</option>
                    <option value="completed">Đã hoàn thành</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Địa điểm</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({...form, location: e.target.value})}
                  className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Ghi chú tổ chức</label>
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
