import React, {useMemo, useRef, useState} from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  Laptop,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import {api} from '../lib/api.ts';
import {usePWAInstall} from '../lib/usePWAInstall.ts';
import {
  AGE_GROUP_LABELS,
  ROLE_LABELS,
  formatMeasurementValue,
} from '../shared/scoring.ts';
import type {
  AgeGroup,
  AuthUser,
  BootstrapSnapshot,
  ConnectedClientInfo,
  Gender,
  LanNetworkInfo,
  MeasurementUnit,
  UserRole,
} from '../shared/types.ts';

interface AdminLanViewProps {
  data: BootstrapSnapshot;
  currentUser: AuthUser;
  lanInfo: LanNetworkInfo | null;
  activeClients: ConnectedClientInfo[];
  wsConnected: boolean;
  onMutated: () => Promise<void>;
  onToast: (msg: string) => void;
}

type SubTab = 'lan' | 'standards' | 'units' | 'users' | 'backup';

export const AdminLanView: React.FC<AdminLanViewProps> = ({
  data,
  currentUser,
  lanInfo,
  activeClients,
  wsConnected,
  onMutated,
  onToast,
}) => {
  const isCommander = currentUser.role === 'commander';
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  const [subTab, setSubTab] = useState<SubTab>('lan');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Standards state
  const [stdGender, setStdGender] = useState<Gender>('nam');
  const [selectedExId, setSelectedExId] = useState<string>(data.exercises[0]?.id || 'ex_100m');
  const [newEx, setNewEx] = useState({
    name: '',
    code: '',
    unit: 'lan' as MeasurementUnit,
    isMandatory: false,
    description: '',
    gioiThreshold: '35',
    khaThreshold: '28',
    datThreshold: '20',
  });

  // Units state
  const [newUnit, setNewUnit] = useState({
    name: '',
    code: '',
    type: 'company' as 'company' | 'platoon',
    parentId: '',
    commanderName: '',
  });

  // Users state
  const [newUser, setNewUser] = useState({
    username: '',
    password: '',
    fullName: '',
    rank: 'Trung úy',
    role: 'officer' as UserRole,
    companyId: '',
  });

  // Unit Settings state
  const [unitName, setUnitName] = useState(data.settings.unitName);
  const [parentUnitName, setParentUnitName] = useState(data.settings.parentUnitName);
  const [passRateTarget, setPassRateTarget] = useState(String(data.settings.passRateTarget));

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const companies = useMemo(() => data.units.filter((u) => u.type === 'company'), [data.units]);
  const unitMap = useMemo(() => new Map(data.units.map((u) => [u.id, u.name])), [data.units]);

  const copyToClipboard = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      onToast(`Đã sao chép địa chỉ LAN: ${url}`);
      setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      onToast('Không thể sao chép tự động, vui lòng bôi đen địa chỉ.');
    }
  };

  const handleSaveStandard = async (
    exerciseId: string,
    gender: Gender,
    ageGroup: AgeGroup,
    gioi: number,
    kha: number,
    dat: number
  ) => {
    try {
      await api.updateStandard({
        exerciseId,
        gender,
        ageGroup,
        gioiThreshold: gioi,
        khaThreshold: kha,
        datThreshold: dat,
      });
      await onMutated();
      onToast('Đã lưu ngưỡng điểm và tự động tính lại xếp loại toàn đơn vị');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lưu tiêu chuẩn thất bại');
    }
  };

  const handleAddExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createExercise({
        ...newEx,
        gioiThreshold: Number(newEx.gioiThreshold),
        khaThreshold: Number(newEx.khaThreshold),
        datThreshold: Number(newEx.datThreshold),
      });
      setNewEx({
        name: '',
        code: '',
        unit: 'lan',
        isMandatory: false,
        description: '',
        gioiThreshold: '35',
        khaThreshold: '28',
        datThreshold: '20',
      });
      await onMutated();
      onToast('Đã thêm nội dung kiểm tra tùy chỉnh');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể thêm bài kiểm tra');
    }
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createUnit({
        name: newUnit.name,
        code: newUnit.code,
        type: newUnit.type,
        parentId: newUnit.type === 'platoon' ? newUnit.parentId || companies[0]?.id : null,
        commanderName: newUnit.commanderName,
      });
      setNewUnit({name: '', code: '', type: 'company', parentId: '', commanderName: ''});
      await onMutated();
      onToast('Đã thêm đơn vị mới vào cơ cấu biên chế');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể thêm đơn vị');
    }
  };

  const handleDeleteUnit = async (id: string) => {
    try {
      await api.deleteUnit(id);
      await onMutated();
      onToast('Đã xóa đơn vị');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xóa đơn vị');
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createUser({
        ...newUser,
        companyId: newUser.role === 'officer' ? newUser.companyId || null : null,
      });
      setNewUser({
        username: '',
        password: '',
        fullName: '',
        rank: 'Trung úy',
        role: 'officer',
        companyId: '',
      });
      await onMutated();
      onToast('Đã cấp tài khoản truy cập LAN mới');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể tạo tài khoản');
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      await api.deleteUser(id);
      await onMutated();
      onToast('Đã thu hồi tài khoản');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xóa tài khoản');
    }
  };

  const handleSaveUnitSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateSettings({
        unitName,
        parentUnitName,
        passRateTarget: Number(passRateTarget),
      });
      await onMutated();
      onToast('Đã lưu thông tin đơn vị');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lưu thất bại');
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const blob = await api.exportBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `quanluc-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Đã tải xuống tệp sao lưu cơ sở dữ liệu JSON');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Xuất sao lưu thất bại');
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      await api.restoreBackup(parsed);
      await onMutated();
      onToast('Đã khôi phục toàn bộ cơ sở dữ liệu từ tệp JSON và đồng bộ LAN');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Tệp sao lưu không hợp lệ');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSeedSample = async () => {
    try {
      await api.seedSample();
      await onMutated();
      onToast('Đã nạp dữ liệu mẫu Tiểu đoàn 1');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể nạp dữ liệu mẫu');
    }
  };

  const selectedExercise = data.exercises.find((e) => e.id === selectedExId) || data.exercises[0];
  const clientsToShow = activeClients.length > 0 ? activeClients : lanInfo?.activeClients || [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#172119]">
          Kết nối LAN, Thang chuẩn QĐNDVN & Quản trị
        </h2>
        <p className="text-xs text-[#556358] mt-0.5">
          Chia sẻ dữ liệu nội bộ qua Wi-Fi/LAN, cấu hình thang điểm theo độ tuổi, phân quyền tài khoản và sao lưu
        </p>
      </div>

      {/* Clean Segmented Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EBF0E8] rounded-lg w-fit">
        {[
          {id: 'lan', label: 'Mạng LAN & Desktop App'},
          {id: 'standards', label: 'Tiêu chuẩn QĐNDVN'},
          ...(isCommander
            ? [
                {id: 'units', label: 'Cơ cấu Đơn vị'},
                {id: 'users', label: 'Tài khoản phân quyền'},
                {id: 'backup', label: 'Sao lưu & Cài đặt'},
              ]
            : []),
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id as SubTab)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === tab.id
                ? 'bg-white text-[#172119] shadow-xs'
                : 'text-[#556358] hover:text-[#172119]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: LAN & DESKTOP APP */}
      {subTab === 'lan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#DFE4DC] rounded-lg p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#172119]">
                  Địa chỉ truy cập trong mạng LAN / Wi-Fi đơn vị
                </h3>
                <p className="text-xs text-[#556358] mt-1">
                  Các máy tính, laptop hoặc máy tính bảng kết nối chung bộ phát Wi-Fi / mạng LAN chỉ cần mở một trong các địa chỉ sau:
                </p>
              </div>
              <Wifi className="w-5 h-5 text-[#2D5234] shrink-0" />
            </div>

            <div className="space-y-2.5">
              {(lanInfo?.lanUrls || [window.location.origin]).map((url) => (
                <div
                  key={url}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#F6F7F4] border border-[#DFE4DC] rounded"
                >
                  <code className="font-mono text-sm text-[#172119] select-all truncate">{url}</code>
                  <button
                    onClick={() => copyToClipboard(url)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-[#DFE4DC] hover:bg-[#EBF1EC] text-[#172119] rounded transition-colors shrink-0 cursor-pointer"
                  >
                    {copiedUrl === url ? <Check className="w-3.5 h-3.5 text-[#1F6B3B]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedUrl === url ? 'Đã chép' : 'Sao chép'}
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#EEF1EC] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-[#556358]">Máy chủ lưu trữ cục bộ</p>
                <p className="font-mono text-[#172119] mt-0.5">{lanInfo?.hostname || 'localhost'}</p>
              </div>
              <div>
                <p className="text-[#556358]">Tệp SQLite (.db)</p>
                <p className="font-mono tabular-nums text-[#172119] mt-0.5">
                  {lanInfo ? `${(lanInfo.dbSizeBytes / 1024).toFixed(1)} KB` : 'Đang hoạt động'}
                </p>
              </div>
            </div>

            {/* Desktop PWA Install Block */}
            <div className="pt-4 border-t border-[#EEF1EC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-[#172119] flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-[#2D5234]" />
                  Cài đặt dạng Phần mềm Desktop độc lập (PWA)
                </h4>
                <p className="text-xs text-[#556358] mt-0.5">
                  Mở Quân Lực thành cửa sổ ứng dụng riêng ngoài màn hình Desktop (Windows/macOS/Linux), không thanh địa chỉ trình duyệt.
                </p>
              </div>
              <div className="shrink-0">
                {isInstalled ? (
                  <span className="text-xs font-medium text-[#1F6B3B]">Đang chạy chế độ Desktop App</span>
                ) : isInstallable ? (
                  <button
                    onClick={install}
                    className="px-4 py-2 bg-[#2D5234] hover:bg-[#224028] text-white text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Cài đặt lên Desktop
                  </button>
                ) : isIOS ? (
                  <button
                    onClick={() => setShowIOSGuide(!showIOSGuide)}
                    className="px-3.5 py-2 border border-[#DFE4DC] hover:bg-[#F0F2ED] text-xs font-medium text-[#172119] rounded cursor-pointer"
                  >
                    Hướng dẫn cài trên iPad/iPhone
                  </button>
                ) : (
                  <span className="text-xs text-[#556358]">
                    Bấm biểu tượng cài đặt trên thanh địa chỉ Chrome / Edge
                  </span>
                )}
              </div>
            </div>

            {showIOSGuide && (
              <div className="p-3 bg-[#F6F7F4] border border-[#DFE4DC] rounded text-xs text-[#172119]">
                Trên Safari iPhone/iPad: Bấm nút <strong>Chia sẻ (Share)</strong> → chọn{' '}
                <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong>.
              </div>
            )}
          </div>

          {/* Live Connected LAN Devices */}
          <div className="lg:col-span-5 bg-white border border-[#DFE4DC] rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF1EC]">
              <div>
                <h3 className="font-display text-base font-bold text-[#172119]">
                  Thiết bị đang đồng bộ trực tiếp
                </h3>
                <p className="text-xs text-[#556358] mt-0.5">
                  Cập nhật tức thì qua WebSocket nội bộ
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F6B3B]">
                <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-[#16A34A]' : 'bg-[#D97706]'}`} />
                {wsConnected ? 'Đang kết nối' : 'Đang nối lại'}
              </span>
            </div>

            <div className="mt-4 divide-y divide-[#EEF1EC]">
              {clientsToShow.length === 0 ? (
                <p className="text-xs text-[#556358] py-6 text-center">
                  Chỉ có máy trạm hiện tại đang kết nối.
                </p>
              ) : (
                clientsToShow.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#172119]">{c.fullName}</p>
                      <p className="text-[#556358]">{ROLE_LABELS[c.role]}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums text-[#556358]">
                      <div>{c.ip}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: QĐNDVN STANDARDS */}
      {subTab === 'standards' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#DFE4DC] rounded-lg p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#172119]">
                  Bảng thang điểm chuẩn QĐNDVN theo nhóm tuổi
                </h3>
                <p className="text-xs text-[#556358]">
                  {isCommander
                    ? 'Chỉ huy có thể điều chỉnh ngưỡng điểm trực tiếp; toàn bộ xếp loại sẽ được tính lại tự động.'
                    : 'Chế độ xem chuẩn đánh giá hiện hành của đơn vị.'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={selectedExercise?.id || ''}
                  onChange={(e) => setSelectedExId(e.target.value)}
                  className="px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                >
                  {data.exercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} {ex.isMandatory ? '(Bắt buộc)' : '(Bổ trợ)'}
                    </option>
                  ))}
                </select>
                <select
                  value={stdGender}
                  onChange={(e) => setStdGender(e.target.value as Gender)}
                  className="px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                >
                  <option value="nam">Nam quân nhân</option>
                  <option value="nu">Nữ quân nhân</option>
                </select>
              </div>
            </div>

            {selectedExercise && (
              <StandardEditorTable
                exercise={selectedExercise}
                gender={stdGender}
                standards={data.standards}
                editable={isCommander}
                onSave={handleSaveStandard}
              />
            )}
          </div>

          {isCommander && (
            <div className="bg-white border border-[#DFE4DC] rounded-lg p-6">
              <h3 className="font-display text-base font-bold text-[#172119] mb-1">
                Thêm nội dung kiểm tra đặc thù của đơn vị
              </h3>
              <p className="text-xs text-[#556358] mb-4">
                Ví dụ: Vượt vật cản K91 (giây), Chống đẩy (lần), Ném lựu đạn xa (mét), Bơi vũ trang...
              </p>

              <form onSubmit={handleAddExercise} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-[#172119] mb-1">Tên bài kiểm tra</label>
                  <input
                    type="text"
                    value={newEx.name}
                    onChange={(e) => setNewEx({...newEx, name: e.target.value})}
                    placeholder="Chống đẩy 2 phút"
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Mã môn</label>
                  <input
                    type="text"
                    value={newEx.code}
                    onChange={(e) => setNewEx({...newEx, code: e.target.value})}
                    placeholder="CHONG_DAY"
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DFE4DC] rounded"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Đơn vị đo</label>
                  <select
                    value={newEx.unit}
                    onChange={(e) => setNewEx({...newEx, unit: e.target.value as MeasurementUnit})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                  >
                    <option value="lan">Số lần (cao hơn tốt hơn)</option>
                    <option value="giay">Giây (thấp hơn tốt hơn)</option>
                    <option value="phut_giay">Phút:Giây (thấp hơn tốt hơn)</option>
                    <option value="met">Mét (cao hơn tốt hơn)</option>
                    <option value="dat_khong_dat">Đạt / Chưa đạt</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Ngưỡng Giỏi / Khá / Đạt</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      step="0.1"
                      value={newEx.gioiThreshold}
                      onChange={(e) => setNewEx({...newEx, gioiThreshold: e.target.value})}
                      className="w-1/3 px-1.5 py-1.5 text-xs font-mono border border-[#DFE4DC] rounded"
                      title="Giỏi"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={newEx.khaThreshold}
                      onChange={(e) => setNewEx({...newEx, khaThreshold: e.target.value})}
                      className="w-1/3 px-1.5 py-1.5 text-xs font-mono border border-[#DFE4DC] rounded"
                      title="Khá"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={newEx.datThreshold}
                      onChange={(e) => setNewEx({...newEx, datThreshold: e.target.value})}
                      className="w-1/3 px-1.5 py-1.5 text-xs font-mono border border-[#DFE4DC] rounded"
                      title="Đạt"
                    />
                  </div>
                </div>
                <div>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#2D5234] hover:bg-[#224028] text-white text-sm font-medium rounded cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Thêm bài
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: UNITS */}
      {subTab === 'units' && isCommander && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#DFE4DC] rounded-lg p-6">
            <h3 className="font-display text-base font-bold text-[#172119] mb-4">
              Thêm Đại đội hoặc Trung đội
            </h3>
            <form onSubmit={handleAddUnit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Cấp đơn vị</label>
                <select
                  value={newUnit.type}
                  onChange={(e) => setNewUnit({...newUnit, type: e.target.value as 'company' | 'platoon'})}
                  className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                >
                  <option value="company">Đại đội</option>
                  <option value="platoon">Trung đội</option>
                </select>
              </div>
              {newUnit.type === 'platoon' && (
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Thuộc Đại đội</label>
                  <select
                    value={newUnit.parentId || companies[0]?.id || ''}
                    onChange={(e) => setNewUnit({...newUnit, parentId: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                    required
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Mã</label>
                  <input
                    type="text"
                    value={newUnit.code}
                    onChange={(e) => setNewUnit({...newUnit, code: e.target.value})}
                    placeholder="C4"
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DFE4DC] rounded"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#172119] mb-1">Tên đơn vị</label>
                  <input
                    type="text"
                    value={newUnit.name}
                    onChange={(e) => setNewUnit({...newUnit, name: e.target.value})}
                    placeholder="Đại đội 4 (Thông tin)"
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Chỉ huy phụ trách</label>
                <input
                  type="text"
                  value={newUnit.commanderName}
                  onChange={(e) => setNewUnit({...newUnit, commanderName: e.target.value})}
                  placeholder="Thượng úy Nguyễn Văn A"
                  className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-[#2D5234] hover:bg-[#224028] text-white text-sm font-medium rounded cursor-pointer"
              >
                Thêm đơn vị
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#DFE4DC] rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DFE4DC]">
              <h3 className="font-display text-base font-bold text-[#172119]">
                Cơ cấu biên chế hiện tại ({data.units.length} đơn vị)
              </h3>
            </div>
            <div className="divide-y divide-[#EEF1EC]">
              {data.units.map((u) => (
                <div key={u.id} className="px-6 py-3 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-mono text-xs text-[#556358] mr-2">{u.code}</span>
                    <span className={u.type === 'company' ? 'font-semibold text-[#172119]' : 'text-[#172119]'}>
                      {u.name}
                    </span>
                    {u.parentId && (
                      <span className="text-xs text-[#556358] ml-2">
                        · {unitMap.get(u.parentId)}
                      </span>
                    )}
                    {u.commanderName && (
                      <div className="text-xs text-[#556358] mt-0.5">Phụ trách: {u.commanderName}</div>
                    )}
                  </div>
                  <button
                    onClick={() => handleDeleteUnit(u.id)}
                    className="p-1.5 text-[#556358] hover:text-[#B91C1C] cursor-pointer"
                    title="Xóa đơn vị"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: USERS */}
      {subTab === 'users' && isCommander && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#DFE4DC] rounded-lg p-6">
            <h3 className="font-display text-base font-bold text-[#172119] mb-1">
              Cấp tài khoản truy cập LAN
            </h3>
            <p className="text-xs text-[#556358] mb-4">
              Cấp tài khoản riêng cho Cán bộ huấn luyện Đại đội hoặc Người xem báo cáo.
            </p>
            <form onSubmit={handleAddUser} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Tên đăng nhập</label>
                  <input
                    type="text"
                    value={newUser.username}
                    onChange={(e) => setNewUser({...newUser, username: e.target.value})}
                    placeholder="canbo_c1"
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DFE4DC] rounded"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Mật khẩu (≥6 ký tự)</label>
                  <input
                    type="password"
                    value={newUser.password}
                    onChange={(e) => setNewUser({...newUser, password: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                    required
                    minLength={6}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Quân hàm</label>
                  <input
                    type="text"
                    value={newUser.rank}
                    onChange={(e) => setNewUser({...newUser, rank: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#172119] mb-1">Họ và tên</label>
                  <input
                    type="text"
                    value={newUser.fullName}
                    onChange={(e) => setNewUser({...newUser, fullName: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Vai trò</label>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser({...newUser, role: e.target.value as UserRole})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                  >
                    <option value="officer">Cán bộ huấn luyện</option>
                    <option value="viewer">Người xem</option>
                    <option value="commander">Chỉ huy</option>
                  </select>
                </div>
                {newUser.role === 'officer' && (
                  <div>
                    <label className="block text-xs font-medium text-[#172119] mb-1">Phạm vi Đại đội</label>
                    <select
                      value={newUser.companyId}
                      onChange={(e) => setNewUser({...newUser, companyId: e.target.value})}
                      className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded bg-white"
                    >
                      <option value="">Toàn đơn vị</option>
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-2 bg-[#2D5234] hover:bg-[#224028] text-white text-sm font-medium rounded cursor-pointer"
              >
                Tạo tài khoản LAN
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#DFE4DC] rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DFE4DC] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#172119]">
                Danh sách tài khoản nội bộ
              </h3>
              <ShieldCheck className="w-4 h-4 text-[#2D5234]" />
            </div>
            <div className="divide-y divide-[#EEF1EC]">
              {(data.users || []).map((u) => (
                <div key={u.id} className="px-6 py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-[#172119]">
                      {u.rank} {u.fullName}
                    </p>
                    <p className="text-xs text-[#556358]">
                      <span className="font-mono">{u.username}</span> · {ROLE_LABELS[u.role]}
                      {u.companyId ? ` · ${unitMap.get(u.companyId)}` : ''}
                    </p>
                  </div>
                  {u.id !== currentUser.id && (
                    <button
                      onClick={() => handleDeleteUser(u.id)}
                      className="text-xs text-[#B91C1C] hover:underline cursor-pointer"
                    >
                      Thu hồi
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: BACKUP & UNIT SETTINGS */}
      {subTab === 'backup' && isCommander && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-[#DFE4DC] rounded-lg p-6">
            <h3 className="font-display text-base font-bold text-[#172119] mb-4">
              Thông tin đơn vị trên biểu mẫu báo cáo
            </h3>
            <form onSubmit={handleSaveUnitSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Đơn vị cấp trên</label>
                <input
                  type="text"
                  value={parentUnitName}
                  onChange={(e) => setParentUnitName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">Tên đơn vị quản lý</label>
                <input
                  type="text"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[#DFE4DC] rounded"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172119] mb-1">
                  Chỉ tiêu tỷ lệ Đạt chuẩn đơn vị (%)
                </label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={passRateTarget}
                  onChange={(e) => setPassRateTarget(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-[#DFE4DC] rounded"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#2D5234] hover:bg-[#224028] text-white text-sm font-medium rounded cursor-pointer"
              >
                Lưu thông tin đơn vị
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 bg-white border border-[#DFE4DC] rounded-lg p-6 space-y-5">
            <div>
              <h3 className="font-display text-base font-bold text-[#172119] flex items-center gap-2">
                <Database className="w-4 h-4 text-[#2D5234]" />
                Sao lưu & Khôi phục dữ liệu cục bộ (JSON)
              </h3>
              <p className="text-xs text-[#556358] mt-1">
                Tải xuống toàn bộ cơ sở dữ liệu (đơn vị, hồ sơ, lịch thi, điểm số, thang chuẩn, nhật ký sức khỏe) thành 1 tệp JSON để lưu vào USB hoặc chuyển sang máy chủ LAN khác.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#2D5234] hover:bg-[#224028] text-white text-sm font-medium rounded cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Tải bản sao lưu JSON
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#DFE4DC] hover:bg-[#F0F2ED] text-[#172119] text-sm font-medium rounded cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Khôi phục từ tệp JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </div>

            {data.units.length === 0 && (
              <div className="pt-4 border-t border-[#EEF1EC]">
                <p className="text-xs text-[#556358] mb-2">
                  Đơn vị chưa có dữ liệu biên chế? Bạn có thể nạp nhanh bộ dữ liệu mẫu Tiểu đoàn 1.
                </p>
                <button
                  onClick={handleSeedSample}
                  className="px-3.5 py-1.5 border border-[#DFE4DC] hover:bg-[#F0F2ED] text-xs font-medium text-[#172119] rounded cursor-pointer"
                >
                  Nạp dữ liệu mẫu Tiểu đoàn 1
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface StandardEditorTableProps {
  exercise: BootstrapSnapshot['exercises'][number];
  gender: Gender;
  standards: BootstrapSnapshot['standards'];
  editable: boolean;
  onSave: (
    exerciseId: string,
    gender: Gender,
    ageGroup: AgeGroup,
    gioi: number,
    kha: number,
    dat: number
  ) => Promise<void>;
}

const StandardEditorTable: React.FC<StandardEditorTableProps> = ({
  exercise,
  gender,
  standards,
  editable,
  onSave,
}) => {
  const ageGroups: AgeGroup[] = ['under_36', '36_40', '41_45', 'over_45'];
  const [edits, setEdits] = useState<Record<string, {gioi: string; kha: string; dat: string}>>({});

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-[#F6F7F4] border-b border-[#DFE4DC] text-xs font-semibold text-[#556358]">
            <th className="py-2.5 px-4">Nhóm tuổi</th>
            <th className="py-2.5 px-4 text-right">Ngưỡng Giỏi</th>
            <th className="py-2.5 px-4 text-right">Ngưỡng Khá</th>
            <th className="py-2.5 px-4 text-right">Ngưỡng Đạt</th>
            <th className="py-2.5 px-4">Hiển thị chuẩn</th>
            {editable && <th className="py-2.5 px-4 text-right">Lưu</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EEF1EC] text-sm">
          {ageGroups.map((ag) => {
            const std = standards.find(
              (s) => s.exerciseId === exercise.id && s.gender === gender && s.ageGroup === ag
            );
            const key = `${exercise.id}::${gender}::${ag}`;
            const cur = edits[key] || {
              gioi: String(std?.gioiThreshold ?? 0),
              kha: String(std?.khaThreshold ?? 0),
              dat: String(std?.datThreshold ?? 0),
            };
            const isDirty = Boolean(edits[key]);

            return (
              <tr key={ag}>
                <td className="py-2.5 px-4 text-xs font-medium text-[#172119]">
                  {AGE_GROUP_LABELS[ag]}
                </td>
                <td className="py-2.5 px-4 text-right">
                  <input
                    type="number"
                    step="0.1"
                    disabled={!editable || exercise.unit === 'dat_khong_dat'}
                    value={cur.gioi}
                    onChange={(e) =>
                      setEdits({...edits, [key]: {...cur, gioi: e.target.value}})
                    }
                    className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums border border-[#DFE4DC] rounded disabled:bg-[#F6F7F4]"
                  />
                </td>
                <td className="py-2.5 px-4 text-right">
                  <input
                    type="number"
                    step="0.1"
                    disabled={!editable || exercise.unit === 'dat_khong_dat'}
                    value={cur.kha}
                    onChange={(e) =>
                      setEdits({...edits, [key]: {...cur, kha: e.target.value}})
                    }
                    className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums border border-[#DFE4DC] rounded disabled:bg-[#F6F7F4]"
                  />
                </td>
                <td className="py-2.5 px-4 text-right">
                  <input
                    type="number"
                    step="0.1"
                    disabled={!editable || exercise.unit === 'dat_khong_dat'}
                    value={cur.dat}
                    onChange={(e) =>
                      setEdits({...edits, [key]: {...cur, dat: e.target.value}})
                    }
                    className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums border border-[#DFE4DC] rounded disabled:bg-[#F6F7F4]"
                  />
                </td>
                <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-[#556358]">
                  {exercise.unit === 'dat_khong_dat'
                    ? 'Hoàn thành cự ly = Đạt'
                    : `G: ${formatMeasurementValue(Number(cur.gioi), exercise.unit)} · K: ${formatMeasurementValue(Number(cur.kha), exercise.unit)} · Đ: ${formatMeasurementValue(Number(cur.dat), exercise.unit)}`}
                </td>
                {editable && (
                  <td className="py-2.5 px-4 text-right">
                    <button
                      disabled={!isDirty || exercise.unit === 'dat_khong_dat'}
                      onClick={async () => {
                        await onSave(
                          exercise.id,
                          gender,
                          ag,
                          Number(cur.gioi),
                          Number(cur.kha),
                          Number(cur.dat)
                        );
                        setEdits((prev) => {
                          const copy = {...prev};
                          delete copy[key];
                          return copy;
                        });
                      }}
                      className="px-3 py-1 text-xs font-medium bg-[#2D5234] hover:bg-[#224028] disabled:opacity-35 text-white rounded cursor-pointer"
                    >
                      Lưu
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {exercise.unit === 'phut_giay' && (
        <p className="mt-2 text-xs text-[#556358]">
          Lưu ý: Môn tính bằng phút:giây lưu ngưỡng theo tổng số giây (ví dụ <span className="font-mono">765</span> giây = <span className="font-mono">12:45</span>).
        </p>
      )}
    </div>
  );
};
