import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FileText,
  Laptop,
  Package,
  Pencil,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import {api} from '../lib/api.ts';
import {usePWAInstall} from '../lib/usePWAInstall.ts';
import {OfflineQrCode} from './OfflineQrCode.tsx';
import {
  ROLE_LABELS,
  findStandard,
  formatStandardThreshold,
  getExerciseUnitLabel,
  parseMeasurementInput,
} from '../shared/scoring.ts';
import type {
  AuthUser,
  BootstrapSnapshot,
  ConnectedClientInfo,
  Exercise,
  LanNetworkInfo,
  MeasurementUnit,
  StandardSet,
  Unit,
  UserRole,
} from '../shared/types.ts';

interface AdminLanViewProps {
  data: BootstrapSnapshot;
  currentUser: AuthUser;
  lanInfo: LanNetworkInfo | null;
  activeClients: ConnectedClientInfo[];
  wsConnected: boolean;
  appBuildId?: string;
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
  appBuildId,
  onMutated,
  onToast,
}) => {
  const isCommander = currentUser.role === 'commander';
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  const [subTab, setSubTab] = useState<SubTab>('lan');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [selectedQrUrl, setSelectedQrUrl] = useState<string>('');
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [releaseFiles, setReleaseFiles] = useState<
    Array<{
      name: string;
      downloadName?: string;
      label: string;
      category: 'exe' | 'pdf' | 'doc';
      sizeBytes: number;
      sha256: string;
      updatedAt?: string;
      buildId?: string;
    }>
  >([]);
  const [releaseBuildId, setReleaseBuildId] = useState<string | null>(null);
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);

  const loadReleaseFiles = async () => {
    try {
      const res = await api.releaseFiles();
      setReleaseFiles(res.files || []);
      setReleaseBuildId(res.buildId || null);
      return res.files || [];
    } catch {
      setReleaseFiles([]);
      setReleaseBuildId(null);
      return [];
    }
  };

  useEffect(() => {
    loadReleaseFiles();
  }, []);

  const handleDownloadRelease = async (file: {
    name: string;
    downloadName?: string;
    sizeBytes: number;
    sha256: string;
  }) => {
    setDownloadingFile(file.name);
    setDownloadProgress(0);
    try {
      // Always refresh metadata from server first so newly rebuilt .exe is guaranteed
      const latestList = await loadReleaseFiles();
      const latestFile = latestList.find((f) => f.name === file.name) || file;

      const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MiB chunks to bypass 32 MiB proxy limits
      const total = latestFile.sizeBytes;
      const assembled = new Uint8Array(total);
      const cacheKey = latestFile.sha256 ? latestFile.sha256.slice(0, 12) : String(Date.now());
      let offset = 0;

      while (offset < total) {
        const end = Math.min(total - 1, offset + CHUNK_SIZE - 1);
        let chunkBuf: ArrayBuffer | null = null;
        let lastErr: unknown = null;

        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            chunkBuf = await api.downloadReleaseChunk(latestFile.name, offset, end, cacheKey);
            break;
          } catch (err) {
            lastErr = err;
          }
        }
        if (!chunkBuf) {
          throw lastErr instanceof Error ? lastErr : new Error('Mất kết nối khi tải phân đoạn tệp.');
        }

        const expectedLen = end - offset + 1;
        if (chunkBuf.byteLength !== expectedLen) {
          throw new Error(`Tệp tải về bị thiếu dữ liệu (${chunkBuf.byteLength}/${expectedLen} bytes).`);
        }

        assembled.set(new Uint8Array(chunkBuf), offset);
        offset += expectedLen;
        setDownloadProgress(Math.round((offset / total) * 100));
      }

      // Verify SHA-256 integrity in browser before saving to disk
      if (latestFile.sha256 && window.crypto?.subtle) {
        const hashBuf = await window.crypto.subtle.digest('SHA-256', assembled);
        const actualSha = Array.from(new Uint8Array(hashBuf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        if (actualSha !== latestFile.sha256) {
          throw new Error('Kiểm tra toàn vẹn SHA-256 không khớp. Vui lòng thử tải lại.');
        }
      }

      const saveName = latestFile.downloadName || latestFile.name;
      const blob = new Blob([assembled], {type: 'application/octet-stream'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = saveName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      onToast(`Đã tải xuống trọn vẹn và xác thực toàn vẹn tệp ${saveName}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể tải tệp phát hành');
    } finally {
      setDownloadingFile(null);
      setDownloadProgress(0);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  // Standards & Standard Sets state
  const standardSets = useMemo(() => data.standardSets || [], [data.standardSets]);
  const [selectedStandardSetId, setSelectedStandardSetId] = useState<string>(
    () => standardSets.find((s) => s.isDefault)?.id || standardSets[0]?.id || ''
  );

  useEffect(() => {
    if (standardSets.length > 0 && !standardSets.some((s) => s.id === selectedStandardSetId)) {
      setSelectedStandardSetId(standardSets.find((s) => s.isDefault)?.id || standardSets[0].id);
    }
  }, [standardSets, selectedStandardSetId]);

  const activeStandardSet = useMemo(
    () => standardSets.find((s) => s.id === selectedStandardSetId) || standardSets[0] || null,
    [standardSets, selectedStandardSetId]
  );

  const [setFormMode, setSetFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [setForm, setSetForm] = useState({
    name: '',
    description: '',
    cloneFromSetId: '',
    isDefault: false,
  });

  const [newEx, setNewEx] = useState({
    name: '',
    code: '',
    category: 'Sức mạnh',
    unit: 'lan' as MeasurementUnit,
    isMandatory: false,
    description: '',
    gioiThreshold: '25',
    khaThreshold: '20',
    datThreshold: '15',
  });

  // Units state
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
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
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      // Fallback for plain HTTP LAN (e.g. http://192.168.x.x:3000 on iPhone Safari)
      try {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedUrl(url);
      onToast(`Đã sao chép địa chỉ LAN: ${url}`);
      setTimeout(() => setCopiedUrl(null), 2000);
    } else {
      onToast('Không thể sao chép tự động, vui lòng chạm giữ địa chỉ để sao chép.');
    }
  };

  const handleOpenCreateSet = () => {
    setSetFormMode('create');
    setEditingSetId(null);
    setSetForm({
      name: '',
      description: '',
      cloneFromSetId: activeStandardSet?.id || standardSets[0]?.id || '',
      isDefault: false,
    });
  };

  const handleOpenEditSet = (setItem: StandardSet) => {
    setSetFormMode('edit');
    setEditingSetId(setItem.id);
    setSetForm({
      name: setItem.name,
      description: setItem.description,
      cloneFromSetId: '',
      isDefault: setItem.isDefault,
    });
  };

  const handleSaveStandardSet = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = setForm.name.trim();
    if (cleanName.length < 2) {
      onToast('Vui lòng nhập tên bộ tiêu chuẩn (tối thiểu 2 ký tự).');
      return;
    }
    try {
      if (setFormMode === 'edit' && editingSetId) {
        await api.updateStandardSet(editingSetId, {
          name: cleanName,
          description: setForm.description.trim(),
          isDefault: setForm.isDefault,
        });
        setSetFormMode('closed');
        setEditingSetId(null);
        await onMutated();
        onToast(`Đã cập nhật bộ tiêu chuẩn "${cleanName}"`);
      } else {
        const res = await api.createStandardSet({
          name: cleanName,
          description: setForm.description.trim(),
          cloneFromSetId: setForm.cloneFromSetId || undefined,
          isDefault: setForm.isDefault,
        });
        setSetFormMode('closed');
        setSelectedStandardSetId(res.id);
        await onMutated();
        onToast(`Đã tạo bộ tiêu chuẩn "${cleanName}"`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu bộ tiêu chuẩn');
    }
  };

  const handleDeleteStandardSet = async (setItem: StandardSet) => {
    try {
      await api.deleteStandardSet(setItem.id);
      if (editingSetId === setItem.id) {
        setSetFormMode('closed');
        setEditingSetId(null);
      }
      await onMutated();
      onToast(`Đã xóa bộ tiêu chuẩn "${setItem.name}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xóa bộ tiêu chuẩn');
    }
  };

  const handleSaveStandard = async (
    exerciseId: string,
    gioi: number,
    kha: number,
    dat: number
  ) => {
    if (!activeStandardSet) return;
    try {
      await api.updateStandard({
        standardSetId: activeStandardSet.id,
        exerciseId,
        gioiThreshold: gioi,
        khaThreshold: kha,
        datThreshold: dat,
      });
      await onMutated();
      onToast(`Đã lưu ngưỡng điểm cho "${activeStandardSet.name}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lưu tiêu chuẩn thất bại');
    }
  };

  const handleAddExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const gioi = parseMeasurementInput(newEx.gioiThreshold, newEx.unit);
    const kha = parseMeasurementInput(newEx.khaThreshold, newEx.unit);
    const dat = parseMeasurementInput(newEx.datThreshold, newEx.unit);
    if (gioi === null || kha === null || dat === null) {
      onToast('Ngưỡng Giỏi / Khá / Đạt chưa đúng định dạng đơn vị đo.');
      return;
    }
    try {
      await api.createExercise({
        ...newEx,
        gioiThreshold: gioi,
        khaThreshold: kha,
        datThreshold: dat,
      });
      setNewEx({
        name: '',
        code: '',
        category: 'Sức mạnh',
        unit: 'lan',
        isMandatory: false,
        description: '',
        gioiThreshold: '25',
        khaThreshold: '20',
        datThreshold: '15',
      });
      await onMutated();
      onToast('Đã thêm nội dung kiểm tra tùy chỉnh');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể thêm bài kiểm tra');
    }
  };

  const handleStartEditUnit = (u: Unit) => {
    setEditingUnitId(u.id);
    setNewUnit({
      name: u.name,
      code: u.code,
      type: u.type,
      parentId: u.parentId || '',
      commanderName: u.commanderName || '',
    });
  };

  const handleCancelEditUnit = () => {
    setEditingUnitId(null);
    setNewUnit({name: '', code: '', type: 'company', parentId: '', commanderName: ''});
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: newUnit.name,
        code: newUnit.code,
        type: newUnit.type,
        parentId: newUnit.type === 'platoon' ? newUnit.parentId || companies[0]?.id : null,
        commanderName: newUnit.commanderName,
      };
      if (editingUnitId) {
        await api.updateUnit(editingUnitId, payload);
        setEditingUnitId(null);
        setNewUnit({name: '', code: '', type: 'company', parentId: '', commanderName: ''});
        await onMutated();
        onToast('Đã cập nhật thông tin đơn vị');
      } else {
        await api.createUnit(payload);
        setNewUnit({name: '', code: '', type: 'company', parentId: '', commanderName: ''});
        await onMutated();
        onToast('Đã thêm đơn vị mới vào cơ cấu biên chế');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu thông tin đơn vị');
    }
  };

  const handleDeleteUnit = async (id: string) => {
    try {
      await api.deleteUnit(id);
      if (editingUnitId === id) handleCancelEditUnit();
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

  const clientsToShow = activeClients.length > 0 ? activeClients : lanInfo?.activeClients || [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#3A1B12]">
          Cài đặt & Sao lưu
        </h2>
        <p className="text-xs text-[#6B4E3D] mt-0.5">
          Kết nối mạng LAN/Wi-Fi, các bộ tiêu chuẩn kiểm tra, cơ cấu đơn vị, phân quyền tài khoản và sao lưu dữ liệu
        </p>
      </div>

      {/* Clean Segmented Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E9DEC0] rounded-lg w-fit">
        {[
          {id: 'lan', label: 'Mạng LAN & Desktop App'},
          {id: 'standards', label: 'Tiêu chuẩn'},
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
                ? 'bg-white text-[#3A1B12] shadow-xs'
                : 'text-[#6B4E3D] hover:text-[#3A1B12]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: LAN & DESKTOP APP */}
      {subTab === 'lan' && (() => {
        const availableUrls =
          lanInfo?.lanUrls && lanInfo.lanUrls.length > 0 ? lanInfo.lanUrls : [window.location.origin];
        const activeQrUrl = availableUrls.includes(selectedQrUrl) ? selectedQrUrl : availableUrls[0];

        return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#DDD0B1] rounded-lg p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#3A1B12]">
                  Địa chỉ truy cập & Mã QR mạng LAN / Wi-Fi đơn vị
                </h3>
                <p className="text-xs text-[#6B4E3D] mt-1">
                  Máy tính, iPhone, iPad cùng mạng Wi-Fi / LAN chỉ cần mở Camera quét mã QR bên dưới hoặc truy cập địa chỉ:
                </p>
              </div>
              <Wifi className="w-5 h-5 text-[#7C1D1B] shrink-0" />
            </div>

            {/* Offline QR Quick-Connect Block for iPhone/iPad */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 p-4 bg-[#FBF6E8] border border-[#DDD0B1] rounded-lg">
              <div className="shrink-0">
                <OfflineQrCode
                  value={activeQrUrl}
                  size={148}
                  label={`Mã QR mở Quân Lực tại ${activeQrUrl}`}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C1D1B]">
                  <QrCode className="w-3.5 h-3.5" />
                  Quét bằng Camera iPhone / iPad (100% ngoại tuyến)
                </div>
                <p className="font-mono text-sm font-semibold text-[#3A1B12] break-all select-all">
                  {activeQrUrl}
                </p>
                <p className="text-xs text-[#6B4E3D] leading-relaxed">
                  Đảm bảo iPhone và máy chủ Windows đang kết nối chung một bộ phát Wi-Fi. Nếu điện thoại chưa vào được, kiểm tra Windows Defender Firewall đã cho phép ứng dụng truy cập <strong>Private network</strong> (cổng <span className="font-mono">{lanInfo?.port || 3000}</span>).
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {availableUrls.map((url, idx) => {
                const isSelectedQr = url === activeQrUrl;
                return (
                  <div
                    key={url}
                    className={`flex items-center justify-between gap-2 sm:gap-3 px-3.5 py-2.5 rounded border transition-colors ${
                      isSelectedQr
                        ? 'bg-[#F4ECD8] border-[#C9B37E]'
                        : 'bg-[#FFFDF8] border-[#DDD0B1]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedQrUrl(url)}
                      className="min-w-0 flex-1 text-left flex items-center gap-2 cursor-pointer"
                      title="Chọn làm địa chỉ hiển thị trên mã QR"
                    >
                      <code className="font-mono text-xs sm:text-sm text-[#3A1B12] select-all truncate">
                        {url}
                      </code>
                      {idx === 0 && (
                        <span className="hidden sm:inline text-[10px] font-semibold text-[#1F6B3B] shrink-0">
                          (Wi-Fi chính)
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(url)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-[#DDD0B1] hover:bg-[#F5E5DC] text-[#3A1B12] rounded transition-colors shrink-0 cursor-pointer"
                    >
                      {copiedUrl === url ? <Check className="w-3.5 h-3.5 text-[#1F6B3B]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUrl === url ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-[#EDE4CE] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <p className="text-[#6B4E3D]">Máy chủ lưu trữ cục bộ</p>
                <p className="font-mono text-[#3A1B12] mt-0.5 truncate">{lanInfo?.hostname || 'localhost'}</p>
              </div>
              <div>
                <p className="text-[#6B4E3D]">Tệp SQLite (.db)</p>
                <p className="font-mono tabular-nums text-[#3A1B12] mt-0.5">
                  {lanInfo ? `${(lanInfo.dbSizeBytes / 1024).toFixed(1)} KB` : 'Đang hoạt động'}
                </p>
              </div>
              <div>
                <p className="text-[#6B4E3D]">Phiên bản đang chạy</p>
                <p className="font-mono text-[#3A1B12] mt-0.5 truncate">
                  {appBuildId || 'v1.2.0'}
                </p>
              </div>
            </div>

            {/* Desktop & iPhone Home Screen Install Block */}
            <div className="pt-4 border-t border-[#EDE4CE] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-[#3A1B12] flex items-center gap-2">
                  {isIOS ? (
                    <Smartphone className="w-4 h-4 text-[#7C1D1B]" />
                  ) : (
                    <Laptop className="w-4 h-4 text-[#7C1D1B]" />
                  )}
                  {isIOS ? 'Ghim lên Màn hình chính iPhone / iPad' : 'Cài đặt dạng Phần mềm Desktop độc lập (PWA)'}
                </h4>
                <p className="text-xs text-[#6B4E3D] mt-0.5">
                  {isIOS
                    ? 'Mở Quân Lực toàn màn hình ngoài thao trường như ứng dụng cài sẵn, thao tác một tay nhanh chóng.'
                    : 'Mở Quân Lực thành cửa sổ ứng dụng riêng ngoài màn hình Desktop (Windows/macOS/Linux), không thanh địa chỉ trình duyệt.'}
                </p>
              </div>
              <div className="shrink-0">
                {isInstalled ? (
                  <span className="text-xs font-medium text-[#1F6B3B]">Đang chạy chế độ Ứng dụng độc lập</span>
                ) : isInstallable ? (
                  <button
                    onClick={install}
                    className="min-h-[40px] px-4 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Cài đặt lên Desktop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(!showIOSGuide)}
                    className="min-h-[40px] px-3.5 py-2 border border-[#DDD0B1] hover:bg-[#EDE2C6] text-xs font-medium text-[#3A1B12] rounded cursor-pointer"
                  >
                    {showIOSGuide ? 'Ẩn hướng dẫn iPhone/iPad' : 'Hướng dẫn cài trên iPhone/iPad'}
                  </button>
                )}
              </div>
            </div>

            {showIOSGuide && (
              <div className="p-3.5 bg-[#F4ECD8] border border-[#DDD0B1] rounded-lg text-xs text-[#3A1B12] space-y-1.5">
                <p className="font-semibold text-[#7C1D1B]">Cách ghim trên Safari iPhone / iPad:</p>
                <p>1. Mở địa chỉ mạng LAN phía trên bằng trình duyệt <strong>Safari</strong> (hoặc quét mã QR bằng Camera).</p>
                <p>2. Chạm nút <strong>Chia sẻ (Share)</strong> ở thanh dưới cùng của Safari.</p>
                <p>3. Chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong> → bấm <strong>Thêm</strong>.</p>
              </div>
            )}
          </div>

          {/* Live Connected LAN Devices */}
          <div className="lg:col-span-5 bg-white border border-[#DDD0B1] rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#EDE4CE]">
              <div>
                <h3 className="font-display text-base font-bold text-[#3A1B12]">
                  Thiết bị đang đồng bộ trực tiếp
                </h3>
                <p className="text-xs text-[#6B4E3D] mt-0.5">
                  Cập nhật tức thì qua WebSocket nội bộ
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F6B3B]">
                <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-[#16A34A]' : 'bg-[#D97706]'}`} />
                {wsConnected ? 'Đang kết nối' : 'Đang nối lại'}
              </span>
            </div>

            <div className="mt-4 divide-y divide-[#EDE4CE]">
              {clientsToShow.length === 0 ? (
                <p className="text-xs text-[#6B4E3D] py-6 text-center">
                  Chỉ có máy trạm hiện tại đang kết nối.
                </p>
              ) : (
                clientsToShow.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#3A1B12]">{c.fullName}</p>
                      <p className="text-[#6B4E3D]">{ROLE_LABELS[c.role]}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums text-[#6B4E3D]">
                      <div>{c.ip}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {releaseFiles.length > 0 && (
            <div className="lg:col-span-12 bg-white border border-[#DDD0B1] rounded-lg p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#EDE4CE]">
                <div>
                  <h3 className="font-display text-base font-bold text-[#3A1B12] flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#7C1D1B]" />
                    Tải bộ cài đặt Desktop Windows (.exe) & Tài liệu PDF
                  </h3>
                  <p className="text-xs text-[#6B4E3D] mt-0.5">
                    Tải trực tiếp tệp chạy độc lập về máy tính Windows (không cần cài Node.js hay công cụ phụ trợ) cùng tài liệu hướng dẫn.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono text-[#6B4E3D]">
                    {releaseBuildId ? `Build ${releaseBuildId}` : 'release/ · v1.2.0'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      loadReleaseFiles().then(() => onToast('Đã cập nhật danh sách bản phát hành mới nhất'));
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium bg-[#FBF6E8] hover:bg-[#F4ECD8] border border-[#DDD0B1] text-[#3A1B12] rounded transition-colors cursor-pointer"
                  >
                    Làm mới
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {releaseFiles
                  .filter((f) => f.category === 'exe' || f.category === 'pdf' || f.name === 'HUONG_DAN_NHANH.txt')
                  .map((file) => {
                    const isExe = file.category === 'exe';
                    return (
                      <div
                        key={file.name}
                        className={`flex items-center justify-between gap-3 p-3.5 rounded-lg border ${
                          isExe
                            ? 'bg-[#FBF6E8] border-[#C9B37E]'
                            : 'bg-[#FFFDF8] border-[#EDE4CE]'
                        }`}
                      >
                        <div className="min-w-0 flex items-start gap-2.5">
                          {isExe ? (
                            <Laptop className="w-5 h-5 text-[#7C1D1B] shrink-0 mt-0.5" />
                          ) : (
                            <FileText className="w-4 h-4 text-[#8C6D3F] shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#3A1B12] truncate">
                              {file.downloadName || file.name}
                            </p>
                            <p className="text-xs text-[#6B4E3D] mt-0.5">
                              {file.label} · <span className="font-mono tabular-nums">{formatFileSize(file.sizeBytes)}</span>
                            </p>
                            {isExe && file.sha256 && (
                              <p className="text-[11px] font-mono text-[#856A56] mt-0.5 truncate">
                                SHA-256: {file.sha256.slice(0, 12)}…
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => handleDownloadRelease(file)}
                          disabled={downloadingFile !== null}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                            isExe
                              ? 'bg-[#7C1D1B] hover:bg-[#5E1312] text-white'
                              : 'bg-white border border-[#DDD0B1] hover:bg-[#F4ECD8] text-[#3A1B12]'
                          }`}
                        >
                          <Download className="w-3.5 h-3.5" />
                          {downloadingFile === file.name
                            ? `Đang tải ${downloadProgress}%`
                            : 'Tải về'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
        );
      })()}

      {/* TAB 2: STANDARDS (MULTIPLE CUSTOM STANDARD SETS) */}
      {subTab === 'standards' && (
        <div className="space-y-6">
          {/* Standard Sets Selector & Management */}
          <div className="bg-white border border-[#DDD0B1] rounded-lg p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#3A1B12]">
                  Danh sách Bộ tiêu chuẩn ({standardSets.length})
                </h3>
                <p className="text-xs text-[#6B4E3D] mt-0.5">
                  Chỉ huy có thể tự đặt tên, thêm mới, chỉnh sửa hoặc xóa các bộ tiêu chuẩn theo từng đối tượng (Học viên sĩ quan, Chiến sĩ nghĩa vụ, Sĩ quan & QNCN theo độ tuổi...).
                </p>
              </div>
              {isCommander && (
                <button
                  type="button"
                  onClick={handleOpenCreateSet}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-xs font-medium rounded transition-colors shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm bộ tiêu chuẩn
                </button>
              )}
            </div>

            {isCommander && setFormMode !== 'closed' && (
              <form
                onSubmit={handleSaveStandardSet}
                className="p-4 bg-[#FBF6E8] border border-[#C9B37E] rounded-lg space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[#3A1B12]">
                    {setFormMode === 'edit' ? 'Chỉnh sửa bộ tiêu chuẩn' : 'Tạo bộ tiêu chuẩn mới'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setSetFormMode('closed');
                      setEditingSetId(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#6B4E3D] hover:text-[#3A1B12] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Đóng
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#3A1B12] mb-1">
                      Tên bộ tiêu chuẩn
                    </label>
                    <input
                      type="text"
                      value={setForm.name}
                      onChange={(e) => setSetForm({...setForm, name: e.target.value})}
                      placeholder="VD: Tiêu chuẩn cho Học viên năm 1, Chiến sĩ nghĩa vụ..."
                      className="w-full px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3A1B12] mb-1">
                      Mô tả / Đối tượng áp dụng (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={setForm.description}
                      onChange={(e) => setSetForm({...setForm, description: e.target.value})}
                      placeholder="VD: Áp dụng cho quân nhân dưới 36 tuổi"
                      className="w-full px-3 py-1.5 text-sm bg-white border border-[#DDD0B1] rounded focus:outline-none focus:border-[#7C1D1B]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    {setFormMode === 'create' && standardSets.length > 0 && (
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-medium text-[#3A1B12] whitespace-nowrap">
                          Sao chép mức điểm từ:
                        </label>
                        <select
                          value={setForm.cloneFromSetId}
                          onChange={(e) => setSetForm({...setForm, cloneFromSetId: e.target.value})}
                          className="px-2.5 py-1 text-xs bg-white border border-[#DDD0B1] rounded"
                        >
                          {standardSets.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <label className="inline-flex items-center gap-2 text-xs text-[#3A1B12] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={setForm.isDefault}
                        onChange={(e) => setSetForm({...setForm, isDefault: e.target.checked})}
                        className="accent-[#7C1D1B]"
                      />
                      Đặt làm bộ tiêu chuẩn mặc định
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSetFormMode('closed');
                        setEditingSetId(null);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-[#6B4E3D] bg-white border border-[#DDD0B1] hover:bg-[#F4ECD8] rounded cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-medium bg-[#7C1D1B] hover:bg-[#5E1312] text-white rounded cursor-pointer"
                    >
                      {setFormMode === 'edit' ? 'Lưu thay đổi' : 'Tạo bộ tiêu chuẩn'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {standardSets.map((setItem) => {
                const isSelected = activeStandardSet?.id === setItem.id;
                return (
                  <div
                    key={setItem.id}
                    onClick={() => setSelectedStandardSetId(setItem.id)}
                    className={`p-3.5 rounded-lg border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                      isSelected
                        ? 'bg-[#FBF6E8] border-[#7C1D1B] ring-1 ring-[#7C1D1B]/20'
                        : 'bg-[#FFFDF8] border-[#DDD0B1] hover:border-[#B9A47A]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[#3A1B12] leading-snug">
                          {setItem.name}
                        </span>
                        {setItem.isDefault && (
                          <span className="text-[11px] font-semibold text-[#7C1D1B] border border-[#7C1D1B]/30 bg-[#7C1D1B]/8 px-1.5 py-0.5 rounded">
                            Mặc định
                          </span>
                        )}
                      </div>
                      {setItem.description && (
                        <p className="text-xs text-[#6B4E3D] mt-1 line-clamp-2">{setItem.description}</p>
                      )}
                    </div>

                    {isCommander && (
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenEditSet(setItem)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#3A1B12] bg-white border border-[#DDD0B1] hover:bg-[#F4ECD8] rounded transition-colors cursor-pointer"
                          title="Đổi tên / Chỉnh sửa bộ tiêu chuẩn"
                        >
                          <Pencil className="w-3 h-3 text-[#7C1D1B]" />
                          Sửa
                        </button>
                        {standardSets.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteStandardSet(setItem)}
                            className="p-1 text-[#6B4E3D] hover:text-[#B91C1C] cursor-pointer"
                            title="Xóa bộ tiêu chuẩn"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Threshold Table for the Active Standard Set */}
          {activeStandardSet && (
            <div className="bg-white border border-[#DDD0B1] rounded-lg p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[#3A1B12]">
                    Bảng thang điểm: {activeStandardSet.name}
                  </h3>
                  <p className="text-xs text-[#6B4E3D] mt-0.5">
                    {isCommander
                      ? 'Bấm nút Sửa ở từng nội dung kiểm tra để điều chỉnh ngưỡng Giỏi / Khá / Đạt riêng cho bộ tiêu chuẩn này.'
                      : 'Bảng tiêu chuẩn đánh giá và xếp loại thể lực cho bộ tiêu chuẩn đang chọn.'}
                  </p>
                </div>
              </div>

              <UnifiedStandardTable
                standardSetId={activeStandardSet.id}
                exercises={data.exercises}
                standards={data.standards}
                editable={isCommander}
                onSave={handleSaveStandard}
              />
            </div>
          )}

          {isCommander && (
            <div className="bg-white border border-[#DDD0B1] rounded-lg p-6">
              <h3 className="font-display text-base font-bold text-[#3A1B12] mb-1">
                Thêm nội dung kiểm tra đặc thù của đơn vị
              </h3>
              <p className="text-xs text-[#6B4E3D] mb-4">
                Hỗ trợ nhập ngưỡng theo dạng <span className="font-mono">13&quot;3</span> / <span className="font-mono">13.3</span> (giây), <span className="font-mono">12&apos;30</span> / <span className="font-mono">12:30</span> (phút:giây), <span className="font-mono">5,00</span> (mét) hoặc số lần.
              </p>

              <form onSubmit={handleAddExercise} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Tên nội dung kiểm tra</label>
                  <input
                    type="text"
                    value={newEx.name}
                    onChange={(e) => setNewEx({...newEx, name: e.target.value})}
                    placeholder="Chống đẩy 2 phút"
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Tiêu chuẩn</label>
                  <select
                    value={newEx.category}
                    onChange={(e) => setNewEx({...newEx, category: e.target.value})}
                    className="w-full px-2.5 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
                  >
                    <option value="Sức nhanh">1. Sức nhanh</option>
                    <option value="Sức mạnh">2. Sức mạnh</option>
                    <option value="Sức bền">3. Sức bền</option>
                    <option value="Bài tập tổng hợp">4. Bài tập tổng hợp</option>
                    <option value="Bơi">5. Bơi</option>
                    <option value="Nội dung khác">6. Nội dung khác</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Mã môn</label>
                  <input
                    type="text"
                    value={newEx.code}
                    onChange={(e) => setNewEx({...newEx, code: e.target.value})}
                    placeholder="CHONG_DAY"
                    className="w-full px-2.5 py-1.5 text-sm font-mono border border-[#DDD0B1] rounded"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">ĐVT</label>
                  <select
                    value={newEx.unit}
                    onChange={(e) => setNewEx({...newEx, unit: e.target.value as MeasurementUnit})}
                    className="w-full px-2.5 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
                  >
                    <option value="lan">Lần</option>
                    <option value="giay">Giây</option>
                    <option value="phut_giay">Phút</option>
                    <option value="met">Mét</option>
                    <option value="dat_khong_dat">Đạt / K.Đạt</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Giỏi / Khá / Đạt</label>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={newEx.gioiThreshold}
                      onChange={(e) => setNewEx({...newEx, gioiThreshold: e.target.value})}
                      className="w-1/3 px-1.5 py-1.5 text-xs font-mono border border-[#DDD0B1] rounded"
                      title="Giỏi"
                      placeholder="Giỏi"
                    />
                    <input
                      type="text"
                      value={newEx.khaThreshold}
                      onChange={(e) => setNewEx({...newEx, khaThreshold: e.target.value})}
                      className="w-1/3 px-1.5 py-1.5 text-xs font-mono border border-[#DDD0B1] rounded"
                      title="Khá"
                      placeholder="Khá"
                    />
                    <input
                      type="text"
                      value={newEx.datThreshold}
                      onChange={(e) => setNewEx({...newEx, datThreshold: e.target.value})}
                      className="w-1/3 px-1.5 py-1.5 text-xs font-mono border border-[#DDD0B1] rounded"
                      title="Đạt"
                      placeholder="Đạt"
                    />
                  </div>
                </div>
                <div>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-sm font-medium rounded cursor-pointer"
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
          <div className="lg:col-span-5 bg-white border border-[#DDD0B1] rounded-lg p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="font-display text-base font-bold text-[#3A1B12]">
                {editingUnitId ? 'Chỉnh sửa thông tin đơn vị' : 'Thêm Đại đội hoặc Trung đội'}
              </h3>
              {editingUnitId && (
                <button
                  type="button"
                  onClick={handleCancelEditUnit}
                  className="inline-flex items-center gap-1 text-xs text-[#6B4E3D] hover:text-[#3A1B12] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Hủy
                </button>
              )}
            </div>
            <form onSubmit={handleSaveUnit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#3A1B12] mb-1">Cấp đơn vị</label>
                <select
                  value={newUnit.type}
                  onChange={(e) => setNewUnit({...newUnit, type: e.target.value as 'company' | 'platoon'})}
                  className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
                >
                  <option value="company">Đại đội</option>
                  <option value="platoon">Trung đội</option>
                </select>
              </div>
              {newUnit.type === 'platoon' && (
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Thuộc Đại đội</label>
                  <select
                    value={newUnit.parentId || companies.find((c) => c.id !== editingUnitId)?.id || ''}
                    onChange={(e) => setNewUnit({...newUnit, parentId: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
                    required
                  >
                    {companies
                      .filter((c) => c.id !== editingUnitId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Mã</label>
                  <input
                    type="text"
                    value={newUnit.code}
                    onChange={(e) => setNewUnit({...newUnit, code: e.target.value})}
                    placeholder="C4"
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DDD0B1] rounded"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Tên đơn vị</label>
                  <input
                    type="text"
                    value={newUnit.name}
                    onChange={(e) => setNewUnit({...newUnit, name: e.target.value})}
                    placeholder="Đại đội 4 (Thông tin)"
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3A1B12] mb-1">Chỉ huy phụ trách</label>
                <input
                  type="text"
                  value={newUnit.commanderName}
                  onChange={(e) => setNewUnit({...newUnit, commanderName: e.target.value})}
                  placeholder="Thượng úy Nguyễn Văn A"
                  className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-sm font-medium rounded cursor-pointer"
                >
                  {editingUnitId ? 'Lưu thay đổi' : 'Thêm đơn vị'}
                </button>
                {editingUnitId && (
                  <button
                    type="button"
                    onClick={handleCancelEditUnit}
                    className="px-4 py-2 bg-white border border-[#DDD0B1] hover:bg-[#F4ECD8] text-[#3A1B12] text-sm font-medium rounded cursor-pointer"
                  >
                    Hủy
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DDD0B1]">
              <h3 className="font-display text-base font-bold text-[#3A1B12]">
                Cơ cấu biên chế hiện tại ({data.units.length} đơn vị)
              </h3>
            </div>
            <div className="divide-y divide-[#EDE4CE]">
              {data.units.map((u) => {
                const isEditing = editingUnitId === u.id;
                return (
                  <div
                    key={u.id}
                    className={`px-6 py-3 flex items-center justify-between gap-3 text-sm transition-colors ${
                      isEditing ? 'bg-[#FBF6E8]' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-xs text-[#6B4E3D] mr-2">{u.code}</span>
                      <span className={u.type === 'company' ? 'font-semibold text-[#3A1B12]' : 'text-[#3A1B12]'}>
                        {u.name}
                      </span>
                      {u.parentId && (
                        <span className="text-xs text-[#6B4E3D] ml-2">
                          · {unitMap.get(u.parentId)}
                        </span>
                      )}
                      {u.commanderName && (
                        <div className="text-xs text-[#6B4E3D] mt-0.5">Phụ trách: {u.commanderName}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEditUnit(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#3A1B12] bg-white border border-[#DDD0B1] hover:bg-[#F4ECD8] rounded transition-colors cursor-pointer"
                        title="Sửa đơn vị"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#7C1D1B]" />
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUnit(u.id)}
                        className="p-1.5 text-[#6B4E3D] hover:text-[#B91C1C] cursor-pointer"
                        title="Xóa đơn vị"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: USERS */}
      {subTab === 'users' && isCommander && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#DDD0B1] rounded-lg p-6">
            <h3 className="font-display text-base font-bold text-[#3A1B12] mb-1">
              Cấp tài khoản truy cập LAN
            </h3>
            <p className="text-xs text-[#6B4E3D] mb-4">
              Cấp tài khoản riêng cho Cán bộ huấn luyện Đại đội hoặc Người xem báo cáo.
            </p>
            <form onSubmit={handleAddUser} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Tên đăng nhập</label>
                  <input
                    type="text"
                    value={newUser.username}
                    onChange={(e) => setNewUser({...newUser, username: e.target.value})}
                    placeholder="canbo_c1"
                    className="w-full px-3 py-1.5 text-sm font-mono border border-[#DDD0B1] rounded"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Mật khẩu (≥6 ký tự)</label>
                  <input
                    type="password"
                    value={newUser.password}
                    onChange={(e) => setNewUser({...newUser, password: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                    required
                    minLength={6}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Quân hàm</label>
                  <input
                    type="text"
                    value={newUser.rank}
                    onChange={(e) => setNewUser({...newUser, rank: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Họ và tên</label>
                  <input
                    type="text"
                    value={newUser.fullName}
                    onChange={(e) => setNewUser({...newUser, fullName: e.target.value})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#3A1B12] mb-1">Vai trò</label>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser({...newUser, role: e.target.value as UserRole})}
                    className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
                  >
                    <option value="officer">Cán bộ huấn luyện</option>
                    <option value="viewer">Người xem</option>
                    <option value="commander">Chỉ huy</option>
                  </select>
                </div>
                {newUser.role === 'officer' && (
                  <div>
                    <label className="block text-xs font-medium text-[#3A1B12] mb-1">Phạm vi Đại đội</label>
                    <select
                      value={newUser.companyId}
                      onChange={(e) => setNewUser({...newUser, companyId: e.target.value})}
                      className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded bg-white"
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
                className="w-full py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-sm font-medium rounded cursor-pointer"
              >
                Tạo tài khoản LAN
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#DDD0B1] rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DDD0B1] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#3A1B12]">
                Danh sách tài khoản nội bộ
              </h3>
              <ShieldCheck className="w-4 h-4 text-[#7C1D1B]" />
            </div>
            <div className="divide-y divide-[#EDE4CE]">
              {(data.users || []).map((u) => (
                <div key={u.id} className="px-6 py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-[#3A1B12]">
                      {u.rank} {u.fullName}
                    </p>
                    <p className="text-xs text-[#6B4E3D]">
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
          <div className="lg:col-span-6 bg-white border border-[#DDD0B1] rounded-lg p-6">
            <h3 className="font-display text-base font-bold text-[#3A1B12] mb-4">
              Thông tin đơn vị trên biểu mẫu báo cáo
            </h3>
            <form onSubmit={handleSaveUnitSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3A1B12] mb-1">Đơn vị cấp trên</label>
                <input
                  type="text"
                  value={parentUnitName}
                  onChange={(e) => setParentUnitName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3A1B12] mb-1">Tên đơn vị quản lý</label>
                <input
                  type="text"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-[#DDD0B1] rounded"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3A1B12] mb-1">
                  Chỉ tiêu tỷ lệ Đạt chuẩn đơn vị (%)
                </label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={passRateTarget}
                  onChange={(e) => setPassRateTarget(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-[#DDD0B1] rounded"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-sm font-medium rounded cursor-pointer"
              >
                Lưu thông tin đơn vị
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 bg-white border border-[#DDD0B1] rounded-lg p-6 space-y-5">
            <div>
              <h3 className="font-display text-base font-bold text-[#3A1B12] flex items-center gap-2">
                <Database className="w-4 h-4 text-[#7C1D1B]" />
                Sao lưu & Khôi phục dữ liệu cục bộ (JSON)
              </h3>
              <p className="text-xs text-[#6B4E3D] mt-1">
                Tải xuống toàn bộ cơ sở dữ liệu (đơn vị, hồ sơ, lịch thi, điểm số, thang chuẩn, nhật ký sức khỏe) thành 1 tệp JSON để lưu vào USB hoặc chuyển sang máy chủ LAN khác.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-sm font-medium rounded cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Tải bản sao lưu JSON
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#DDD0B1] hover:bg-[#EDE2C6] text-[#3A1B12] text-sm font-medium rounded cursor-pointer"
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
              <div className="pt-4 border-t border-[#EDE4CE]">
                <p className="text-xs text-[#6B4E3D] mb-2">
                  Đơn vị chưa có dữ liệu biên chế? Bạn có thể nạp nhanh bộ dữ liệu mẫu Tiểu đoàn 1.
                </p>
                <button
                  onClick={handleSeedSample}
                  className="px-3.5 py-1.5 border border-[#DDD0B1] hover:bg-[#EDE2C6] text-xs font-medium text-[#3A1B12] rounded cursor-pointer"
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

const CATEGORY_ORDER = [
  'Sức nhanh',
  'Sức mạnh',
  'Sức bền',
  'Bài tập tổng hợp',
  'Bơi',
  'Nội dung khác',
];

interface UnifiedStandardTableProps {
  standardSetId: string;
  exercises: Exercise[];
  standards: BootstrapSnapshot['standards'];
  editable: boolean;
  onSave: (exerciseId: string, gioi: number, kha: number, dat: number) => Promise<void>;
}

const UnifiedStandardTable: React.FC<UnifiedStandardTableProps> = ({
  standardSetId,
  exercises,
  standards,
  editable,
  onSave,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{gioi: string; kha: string; dat: string}>({
    gioi: '',
    kha: '',
    dat: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEditingId(null);
  }, [standardSetId]);

  const grouped = useMemo(() => {
    const map = new Map<string, Exercise[]>();
    for (const ex of exercises) {
      const cat = ex.category || 'Nội dung khác';
      const arr = map.get(cat) || [];
      arr.push(ex);
      map.set(cat, arr);
    }
    const orderedKeys = [
      ...CATEGORY_ORDER.filter((c) => map.has(c)),
      ...Array.from(map.keys()).filter((c) => !CATEGORY_ORDER.includes(c)),
    ];
    return orderedKeys.map((cat, idx) => ({
      tt: idx + 1,
      category: cat,
      items: map.get(cat)!,
    }));
  }, [exercises]);

  const startEdit = (ex: Exercise) => {
    const std = findStandard(standards, ex.id, standardSetId);
    setEditingId(ex.id);
    setDraft({
      gioi: std ? formatStandardThreshold(std.gioiThreshold, ex.unit) : '',
      kha: std ? formatStandardThreshold(std.khaThreshold, ex.unit) : '',
      dat: std ? formatStandardThreshold(std.datThreshold, ex.unit) : '',
    });
  };

  const handleSaveRow = async (ex: Exercise) => {
    const gioi = parseMeasurementInput(draft.gioi, ex.unit);
    const kha = parseMeasurementInput(draft.kha, ex.unit);
    const dat = parseMeasurementInput(draft.dat, ex.unit);
    if (gioi === null || kha === null || dat === null) return;
    setSaving(true);
    try {
      await onSave(ex.id, gioi, kha, dat);
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overflow-x-auto border border-[#DDD0B1] rounded-lg">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-[#7C1D1B] text-white text-xs font-semibold">
            <th rowSpan={2} className="py-2.5 px-3 text-center border-r border-white/20 w-12">
              TT
            </th>
            <th rowSpan={2} className="py-2.5 px-4 border-r border-white/20">
              Nội dung kiểm tra
            </th>
            <th rowSpan={2} className="py-2.5 px-3 text-center border-r border-white/20 w-24">
              ĐVT
            </th>
            <th colSpan={3} className="py-2 px-3 text-center border-b border-white/20">
              Thành tích và xếp loại
            </th>
            {editable && (
              <th rowSpan={2} className="py-2.5 px-3 text-center border-l border-white/20 w-28">
                Thao tác
              </th>
            )}
          </tr>
          <tr className="bg-[#661614] text-[#F5D67B] text-xs font-semibold">
            <th className="py-2 px-3 text-center border-r border-white/15 w-28">Giỏi</th>
            <th className="py-2 px-3 text-center border-r border-white/15 w-28">Khá</th>
            <th className="py-2 px-3 text-center w-28">Đạt</th>
          </tr>
        </thead>
        <tbody className="text-sm divide-y divide-[#DDD0B1]">
          {grouped.map((group) => (
            <React.Fragment key={group.category}>
              <tr className="bg-[#F4ECD8]">
                <td className="py-2 px-3 text-center font-bold text-[#7C1D1B] border-r border-[#DDD0B1] font-mono">
                  {group.tt}
                </td>
                <td
                  colSpan={editable ? 6 : 5}
                  className="py-2 px-4 font-bold text-[#3A1B12]"
                >
                  {group.category}
                </td>
              </tr>
              {group.items.map((ex) => {
                const std = findStandard(standards, ex.id, standardSetId);
                const isEditing = editingId === ex.id;
                return (
                  <tr key={ex.id} className={isEditing ? 'bg-[#FBF6E8]' : 'bg-white hover:bg-[#FFFDF8]'}>
                    <td className="py-2 px-3 border-r border-[#EDE4CE]" />
                    <td className="py-2 px-4 text-[#3A1B12] border-r border-[#EDE4CE]">
                      {ex.name}
                    </td>
                    <td className="py-2 px-3 text-center text-[#6B4E3D] border-r border-[#EDE4CE]">
                      {getExerciseUnitLabel(ex)}
                    </td>
                    {isEditing ? (
                      <>
                        <td className="py-1.5 px-2 text-center border-r border-[#EDE4CE]">
                          <input
                            type="text"
                            value={draft.gioi}
                            onChange={(e) => setDraft({...draft, gioi: e.target.value})}
                            className="w-20 px-2 py-1 text-center text-xs font-mono tabular-nums bg-white border border-[#C9B37E] rounded focus:outline-none focus:border-[#7C1D1B]"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center border-r border-[#EDE4CE]">
                          <input
                            type="text"
                            value={draft.kha}
                            onChange={(e) => setDraft({...draft, kha: e.target.value})}
                            className="w-20 px-2 py-1 text-center text-xs font-mono tabular-nums bg-white border border-[#C9B37E] rounded focus:outline-none focus:border-[#7C1D1B]"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <input
                            type="text"
                            value={draft.dat}
                            onChange={(e) => setDraft({...draft, dat: e.target.value})}
                            className="w-20 px-2 py-1 text-center text-xs font-mono tabular-nums bg-white border border-[#C9B37E] rounded focus:outline-none focus:border-[#7C1D1B]"
                          />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-2 px-3 text-center font-mono tabular-nums font-medium text-[#1F6B3B] border-r border-[#EDE4CE]">
                          {std ? formatStandardThreshold(std.gioiThreshold, ex.unit) : '—'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono tabular-nums font-medium text-[#1D5B8C] border-r border-[#EDE4CE]">
                          {std ? formatStandardThreshold(std.khaThreshold, ex.unit) : '—'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono tabular-nums font-medium text-[#9A6700]">
                          {std ? formatStandardThreshold(std.datThreshold, ex.unit) : '—'}
                        </td>
                      </>
                    )}
                    {editable && (
                      <td className="py-1.5 px-2 text-center border-l border-[#EDE4CE]">
                        {ex.unit === 'dat_khong_dat' ? (
                          <span className="text-xs text-[#6B4E3D]">Cố định</span>
                        ) : isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleSaveRow(ex)}
                              className="px-2 py-1 text-xs font-medium bg-[#7C1D1B] hover:bg-[#5E1312] text-white rounded cursor-pointer disabled:opacity-50"
                            >
                              Lưu
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-1.5 py-1 text-xs text-[#6B4E3D] hover:text-[#3A1B12] cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(ex)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#3A1B12] bg-white border border-[#DDD0B1] hover:bg-[#F4ECD8] rounded transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3 h-3 text-[#7C1D1B]" />
                            Sửa
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
};
