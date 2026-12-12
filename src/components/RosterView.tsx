import React, {useMemo, useState} from 'react';
import {
  Line,
  LineChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {Edit3, Plus, Search, Trash2, X} from 'lucide-react';
import {api} from '../lib/api.ts';
import {
  AGE_GROUP_LABELS,
  GRADE_LABELS,
  HEALTH_CATEGORY_LABELS,
  calculateAge,
  calculateBmi,
  evaluateOverallSoldierGrade,
  getAgeGroup,
} from '../shared/scoring.ts';
import type {
  AuthUser,
  BootstrapSnapshot,
  GradeLevel,
  HealthCategory,
  Soldier,
} from '../shared/types.ts';

interface RosterViewProps {
  data: BootstrapSnapshot;
  currentUser: AuthUser;
  selectedSoldier: Soldier | null;
  onSelectSoldier: (s: Soldier | null) => void;
  onMutated: () => Promise<void>;
  onToast: (msg: string) => void;
}

const GRADE_TEXT_COLORS: Record<GradeLevel, string> = {
  gioi: 'text-[#1F6B3B] font-semibold',
  kha: 'text-[#1D5B8C] font-semibold',
  dat: 'text-[#9A6700] font-medium',
  khong_dat: 'text-[#B91C1C] font-semibold',
  mien: 'text-[#6B4E3D] font-medium',
  chua_nhap: 'text-[#869288]',
};

export const RosterView: React.FC<RosterViewProps> = ({
  data,
  currentUser,
  selectedSoldier,
  onSelectSoldier,
  onMutated,
  onToast,
}) => {
  const canEdit = currentUser.role === 'commander' || currentUser.role === 'officer';
  const isCommander = currentUser.role === 'commander';

  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const platoons = useMemo(() => data.units.filter((u) => u.type === 'platoon'), [data.units]);
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);

  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState(
    currentUser.role === 'officer' && currentUser.companyId ? currentUser.companyId : 'all'
  );
  const [platoonFilter, setPlatoonFilter] = useState('all');
  const [ageFilter, setAgeFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSoldier, setEditingSoldier] = useState<Soldier | null>(null);
  const [formState, setFormState] = useState({
    code: '',
    fullName: '',
    rank: 'Binh nhất',
    position: 'Chiến sĩ',
    birthYear: 2003,
    gender: 'nam' as 'nam' | 'nu',
    companyId: '',
    platoonId: '',
    heightCm: '170',
    weightKg: '64',
    healthCategory: 'loai_1' as HealthCategory,
    healthNote: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const visiblePlatoons = useMemo(
    () => (companyFilter === 'all' ? platoons : platoons.filter((p) => p.parentId === companyFilter)),
    [platoons, companyFilter]
  );

  const latestSession = useMemo(
    () => data.sessions.find((s) => s.status === 'active' || s.status === 'completed') || data.sessions[0],
    [data.sessions]
  );

  const filteredSoldiers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.soldiers.filter((s) => {
      if (companyFilter !== 'all' && s.companyId !== companyFilter) return false;
      if (platoonFilter !== 'all' && s.platoonId !== platoonFilter) return false;
      if (ageFilter !== 'all' && getAgeGroup(s.birthYear) !== ageFilter) return false;
      if (healthFilter !== 'all' && s.healthCategory !== healthFilter) return false;
      if (q) {
        const hay = `${s.code} ${s.fullName} ${s.rank} ${s.position}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.soldiers, search, companyFilter, platoonFilter, ageFilter, healthFilter]);

  const openCreateModal = () => {
    const defaultComp =
      currentUser.role === 'officer' && currentUser.companyId
        ? currentUser.companyId
        : companies[0]?.id || '';
    const defaultPlat = platoons.find((p) => p.parentId === defaultComp)?.id || '';
    setEditingSoldier(null);
    setFormState({
      code: `QN-${Math.floor(400 + Math.random() * 500)}`,
      fullName: '',
      rank: 'Binh nhất',
      position: 'Chiến sĩ',
      birthYear: 2003,
      gender: 'nam',
      companyId: defaultComp,
      platoonId: defaultPlat,
      heightCm: '170',
      weightKg: '64',
      healthCategory: 'loai_1',
      healthNote: '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (s: Soldier) => {
    setEditingSoldier(s);
    setFormState({
      code: s.code,
      fullName: s.fullName,
      rank: s.rank,
      position: s.position,
      birthYear: s.birthYear,
      gender: s.gender,
      companyId: s.companyId,
      platoonId: s.platoonId || '',
      heightCm: s.heightCm ? String(s.heightCm) : '',
      weightKg: s.weightKg ? String(s.weightKg) : '',
      healthCategory: s.healthCategory,
      healthNote: s.healthNote,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveSoldier = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        ...formState,
        birthYear: Number(formState.birthYear),
        platoonId: formState.platoonId || null,
        heightCm: formState.heightCm ? Number(formState.heightCm) : null,
        weightKg: formState.weightKg ? Number(formState.weightKg) : null,
        exemptExerciseIds: editingSoldier?.exemptExerciseIds || [],
      };
      if (editingSoldier) {
        await api.updateSoldier(editingSoldier.id, payload);
        onToast(`Đã cập nhật hồ sơ ${formState.fullName}`);
      } else {
        await api.createSoldier(payload);
        onToast(`Đã thêm quân nhân ${formState.fullName}`);
      }
      setModalOpen(false);
      await onMutated();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Lưu thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSoldier = async (s: Soldier) => {
    try {
      await api.deleteSoldier(s.id);
      if (selectedSoldier?.id === s.id) onSelectSoldier(null);
      onToast(`Đã xóa hồ sơ ${s.fullName} khỏi biên chế hiện tại`);
      await onMutated();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xóa quân nhân');
    }
  };

  // Progression chart data for currently inspected soldier
  const soldierDetailHistory = useMemo(() => {
    if (!selectedSoldier) return {sessions: [], chartData: []};
    const chronological = [...data.sessions].sort((a, b) => a.date.localeCompare(b.date));
    const rows = chronological.map((ses) => {
      const sResults = data.results.filter(
        (r) => r.sessionId === ses.id && r.soldierId === selectedSoldier.id
      );
      const overall = evaluateOverallSoldierGrade(selectedSoldier, sResults, data.exercises);
      const r100 = sResults.find((r) => r.exerciseId === 'ex_100m');
      const r3k = sResults.find((r) => r.exerciseId === 'ex_3000m');
      const rXd = sResults.find((r) => r.exerciseId === 'ex_xadon');
      return {
        session: ses,
        overall,
        sResults,
        dateLabel: ses.date.slice(5),
        chay100: r100?.rawValue ?? null,
        xadon: rXd?.rawValue ?? null,
        chay3000Min: r3k?.rawValue ? Math.round((r3k.rawValue / 60) * 100) / 100 : null,
      };
    });
    return {
      sessions: rows.filter((x) => x.sResults.length > 0),
      chartData: rows.filter((x) => x.xadon !== null || x.chay100 !== null),
    };
  }, [data.exercises, data.results, data.sessions, selectedSoldier]);

  const modalPlatoons = useMemo(
    () => platoons.filter((p) => p.parentId === formState.companyId),
    [platoons, formState.companyId]
  );

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#3A1B12]">
            Hồ sơ quân nhân theo biên chế
          </h2>
          <p className="text-xs text-[#6B4E3D] mt-0.5 tabular-nums">
            Hiển thị {filteredSoldiers.length} / {data.soldiers.length} quân nhân
          </p>
        </div>

        {canEdit && (
          <button
            onClick={openCreateModal}
            disabled={companies.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] disabled:opacity-50 text-white text-sm font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm quân nhân
          </button>
        )}
      </div>

      <div className="bg-white border border-[#DDD0B1] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B4E3D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm họ tên, mã QN, cấp bậc..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F4ECD8] border border-[#DDD0B1] rounded focus:outline-none focus:bg-white focus:border-[#7C1D1B]"
          />
        </div>

        <select
          value={companyFilter}
          onChange={(e) => {
            setCompanyFilter(e.target.value);
            setPlatoonFilter('all');
          }}
          className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
        >
          <option value="all">Tất cả Đại đội</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={platoonFilter}
          onChange={(e) => setPlatoonFilter(e.target.value)}
          className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
        >
          <option value="all">Tất cả Trung đội</option>
          {visiblePlatoons.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({unitMap.get(p.parentId || '')})
            </option>
          ))}
        </select>

        <select
          value={ageFilter}
          onChange={(e) => setAgeFilter(e.target.value)}
          className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
        >
          <option value="all">Tất cả nhóm tuổi</option>
          {Object.entries(AGE_GROUP_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          value={healthFilter}
          onChange={(e) => setHealthFilter(e.target.value)}
          className="px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
        >
          <option value="all">Mọi tình trạng sức khỏe</option>
          {Object.entries(HEALTH_CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Main Split: Table + Slide-Over Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={`${selectedSoldier ? 'xl:col-span-7' : 'xl:col-span-12'} bg-white border border-[#DDD0B1] rounded-lg overflow-hidden`}>
          {filteredSoldiers.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6B4E3D]">
              Không tìm thấy quân nhân nào phù hợp với điều kiện lọc hiện tại.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F4ECD8] border-b border-[#DDD0B1] text-xs font-semibold text-[#6B4E3D]">
                    <th className="py-2.5 px-3">Mã QN</th>
                    <th className="py-2.5 px-3">Họ tên & Cấp bậc</th>
                    <th className="py-2.5 px-3">Biên chế</th>
                    <th className="py-2.5 px-3 text-right">Tuổi</th>
                    <th className="py-2.5 px-3 text-right">BMI</th>
                    <th className="py-2.5 px-3">Sức khỏe</th>
                    <th className="py-2.5 px-3">Đợt gần nhất</th>
                    {canEdit && <th className="py-2.5 px-3 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE4CE] text-sm">
                  {filteredSoldiers.map((s) => {
                    const isSelected = selectedSoldier?.id === s.id;
                    const sResults = latestSession
                      ? data.results.filter((r) => r.sessionId === latestSession.id && r.soldierId === s.id)
                      : [];
                    const overall = evaluateOverallSoldierGrade(s, sResults, data.exercises);
                    const canEditRow =
                      isCommander ||
                      (currentUser.role === 'officer' &&
                        (!currentUser.companyId || currentUser.companyId === s.companyId));

                    return (
                      <tr
                        key={s.id}
                        onClick={() => onSelectSoldier(s)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#F5E5DC]' : 'hover:bg-[#F4ECD8]'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-[#6B4E3D]">
                          {s.code}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#3A1B12]">{s.fullName}</div>
                          <div className="text-xs text-[#6B4E3D]">
                            {s.rank}
                            {s.position ? ` · ${s.position}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#6B4E3D]">
                          <div>{unitMap.get(s.companyId) || '—'}</div>
                          {s.platoonId && (
                            <div className="text-[#856A56]">{unitMap.get(s.platoonId)}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#3A1B12]">
                          {calculateAge(s.birthYear)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#6B4E3D]">
                          {calculateBmi(s.heightCm, s.weightKg)}
                        </td>
                        <td className="py-2.5 px-3 text-xs">
                          <span
                            className={
                              s.healthCategory === 'tam_mien'
                                ? 'text-[#B91C1C] font-medium'
                                : s.healthCategory === 'loai_1'
                                  ? 'text-[#1F6B3B]'
                                  : 'text-[#9A6700]'
                            }
                          >
                            {HEALTH_CATEGORY_LABELS[s.healthCategory]}
                          </span>
                        </td>
                        <td className={`py-2.5 px-3 text-xs ${GRADE_TEXT_COLORS[overall.grade]}`}>
                          {GRADE_LABELS[overall.grade]}
                        </td>
                        {canEdit && (
                          <td
                            className="py-2.5 px-3 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {canEditRow && (
                              <button
                                onClick={() => openEditModal(s)}
                                title="Sửa hồ sơ"
                                className="p-1.5 text-[#6B4E3D] hover:text-[#3A1B12] hover:bg-[#E6D9B8] rounded transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isCommander && (
                              <button
                                onClick={() => handleDeleteSoldier(s)}
                                title="Xóa khỏi biên chế"
                                className="p-1.5 text-[#6B4E3D] hover:text-[#B91C1C] hover:bg-[#FEE2E2] rounded transition-colors ml-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Soldier Detail Inspector */}
        {selectedSoldier && (
          <div className="xl:col-span-5 bg-white border border-[#DDD0B1] rounded-lg p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EDE4CE]">
              <div>
                <p className="text-xs font-mono text-[#6B4E3D]">
                  {selectedSoldier.code} · {AGE_GROUP_LABELS[getAgeGroup(selectedSoldier.birthYear)]}
                </p>
                <h3 className="mt-1 font-display text-lg font-bold text-[#3A1B12]">
                  {selectedSoldier.rank} {selectedSoldier.fullName}
                </h3>
                <p className="text-xs text-[#6B4E3D] mt-0.5">
                  {selectedSoldier.position || 'Quân nhân'} · {unitMap.get(selectedSoldier.companyId)}
                  {selectedSoldier.platoonId ? ` / ${unitMap.get(selectedSoldier.platoonId)}` : ''}
                </p>
              </div>
              <button
                onClick={() => onSelectSoldier(null)}
                className="p-1.5 text-[#6B4E3D] hover:text-[#3A1B12] rounded hover:bg-[#EDE2C6] cursor-pointer"
                aria-label="Đóng chi tiết"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center py-2 border-b border-[#EDE4CE]">
              <div>
                <p className="text-xs text-[#6B4E3D]">Năm sinh</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#3A1B12] mt-0.5">
                  {selectedSoldier.birthYear} ({calculateAge(selectedSoldier.birthYear)}t)
                </p>
              </div>
              <div>
                <p className="text-xs text-[#6B4E3D]">Thể hình</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#3A1B12] mt-0.5">
                  {selectedSoldier.heightCm || '—'}cm / {selectedSoldier.weightKg || '—'}kg
                </p>
              </div>
              <div>
                <p className="text-xs text-[#6B4E3D]">Chỉ số BMI</p>
                <p className="font-mono tabular-nums text-sm font-semibold text-[#3A1B12] mt-0.5">
                  {calculateBmi(selectedSoldier.heightCm, selectedSoldier.weightKg)}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-[#3A1B12] mb-1">Tình trạng sức khỏe</h4>
              <p className="text-sm text-[#3A1B12]">
                {HEALTH_CATEGORY_LABELS[selectedSoldier.healthCategory]}
              </p>
              {selectedSoldier.healthNote && (
                <p className="text-xs text-[#6B4E3D] mt-1">{selectedSoldier.healthNote}</p>
              )}
            </div>

            {soldierDetailHistory.chartData.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-[#3A1B12] mb-2">
                  Tiến bộ Xà đơn (lần) & Chạy 100m (giây)
                </h4>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={soldierDetailHistory.chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7DCC0" />
                      <XAxis dataKey="dateLabel" tick={{fontSize: 11, fill: '#6B4E3D'}} />
                      <YAxis tick={{fontSize: 11, fill: '#6B4E3D'}} width={32} />
                      <Tooltip contentStyle={{fontSize: '12px', borderRadius: '6px'}} />
                      <Line type="monotone" dataKey="xadon" name="Xà đơn (lần)" stroke="#7C1D1B" strokeWidth={2} dot={{r: 3}} />
                      <Line type="monotone" dataKey="chay100" name="Chạy 100m (s)" stroke="#A87412" strokeWidth={2} dot={{r: 3}} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold text-[#3A1B12] mb-2">
                Lịch sử kết quả các đợt kiểm tra
              </h4>
              {soldierDetailHistory.sessions.length === 0 ? (
                <p className="text-xs text-[#6B4E3D]">Chưa có kết quả kiểm tra nào được ghi nhận.</p>
              ) : (
                <div className="space-y-3">
                  {soldierDetailHistory.sessions.map(({session, overall, sResults}) => (
                    <div key={session.id} className="border border-[#EDE4CE] rounded p-3">
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-semibold text-[#3A1B12]">{session.title}</span>
                        <span className={GRADE_TEXT_COLORS[overall.grade]}>
                          {GRADE_LABELS[overall.grade]}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                        {sResults.map((r) => {
                          const ex = data.exercises.find((e) => e.id === r.exerciseId);
                          return (
                            <div key={r.id} className="flex items-center justify-between">
                              <span className="text-[#6B4E3D] truncate">{ex?.name || r.exerciseId}:</span>
                              <span className="font-mono tabular-nums text-[#3A1B12]">
                                {r.displayValue || '—'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Soldier Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DDD0B1] rounded-lg w-full max-w-xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#EDE4CE]">
              <h3 className="font-display text-lg font-bold text-[#3A1B12]">
                {editingSoldier ? 'Cập nhật hồ sơ quân nhân' : 'Thêm quân nhân mới'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#6B4E3D] hover:text-[#3A1B12] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSoldier} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Mã quân nhân</label>
                  <input
                    type="text"
                    value={formState.code}
                    onChange={(e) => setFormState({...formState, code: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Họ và tên</label>
                  <input
                    type="text"
                    value={formState.fullName}
                    onChange={(e) => setFormState({...formState, fullName: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Quân hàm</label>
                  <input
                    type="text"
                    value={formState.rank}
                    onChange={(e) => setFormState({...formState, rank: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Chức vụ</label>
                  <input
                    type="text"
                    value={formState.position}
                    onChange={(e) => setFormState({...formState, position: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Giới tính</label>
                  <select
                    value={formState.gender}
                    onChange={(e) => setFormState({...formState, gender: e.target.value as 'nam' | 'nu'})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white focus:outline-none focus:border-[#7C1D1B]"
                  >
                    <option value="nam">Nam</option>
                    <option value="nu">Nữ</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Đại đội</label>
                  <select
                    value={formState.companyId}
                    onChange={(e) => {
                      const nextComp = e.target.value;
                      const firstPlat = platoons.find((p) => p.parentId === nextComp)?.id || '';
                      setFormState({...formState, companyId: nextComp, platoonId: firstPlat});
                    }}
                    disabled={currentUser.role === 'officer' && Boolean(currentUser.companyId)}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white focus:outline-none focus:border-[#7C1D1B]"
                    required
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Trung đội</label>
                  <select
                    value={formState.platoonId}
                    onChange={(e) => setFormState({...formState, platoonId: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white focus:outline-none focus:border-[#7C1D1B]"
                  >
                    <option value="">— Không phân Trung đội —</option>
                    {modalPlatoons.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Năm sinh</label>
                  <input
                    type="number"
                    min={1965}
                    max={2010}
                    value={formState.birthYear}
                    onChange={(e) => setFormState({...formState, birthYear: Number(e.target.value)})}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Chiều cao (cm)</label>
                  <input
                    type="number"
                    value={formState.heightCm}
                    onChange={(e) => setFormState({...formState, heightCm: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Cân nặng (kg)</label>
                  <input
                    type="number"
                    value={formState.weightKg}
                    onChange={(e) => setFormState({...formState, weightKg: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Phân loại sức khỏe</label>
                  <select
                    value={formState.healthCategory}
                    onChange={(e) =>
                      setFormState({...formState, healthCategory: e.target.value as HealthCategory})
                    }
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white focus:outline-none focus:border-[#7C1D1B]"
                  >
                    {Object.entries(HEALTH_CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Ghi chú y tế</label>
                  <input
                    type="text"
                    value={formState.healthNote}
                    onChange={(e) => setFormState({...formState, healthNote: e.target.value})}
                    placeholder="Tình trạng thể lực / chấn thương..."
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                  />
                </div>
              </div>

              {formError && (
                <p className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="pt-3 border-t border-[#EDE4CE] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#6B4E3D] hover:text-[#3A1B12] rounded cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] disabled:opacity-50 text-white text-sm font-medium rounded transition-colors cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : editingSoldier ? 'Lưu thay đổi' : 'Thêm quân nhân'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
