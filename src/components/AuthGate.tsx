import React, {useState} from 'react';
import {Lock, Shield, UserCheck, Wifi} from 'lucide-react';
import {api, setAuthToken} from '../lib/api.ts';
import type {AuthUser} from '../shared/types.ts';

interface AuthGateProps {
  needsSetup: boolean;
  initialUnitName: string;
  initialParentUnitName: string;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  needsSetup,
  initialUnitName,
  initialParentUnitName,
  onAuthenticated,
}) => {
  const [username, setUsername] = useState(needsSetup ? 'chihuy' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState(needsSetup ? 'Nguyễn Văn Minh' : '');
  const [rank, setRank] = useState('Thiếu tá');
  const [unitName, setUnitName] = useState(initialUnitName || 'Tiểu đoàn 1 — Trung đoàn Bộ binh');
  const [parentUnitName, setParentUnitName] = useState(initialParentUnitName || 'Sư đoàn 308 — Quân đoàn 12');
  const [loadSampleData, setLoadSampleData] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận chưa khớp.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.setupCommander({
        username,
        password,
        fullName,
        rank,
        unitName,
        parentUnitName,
        loadSampleData,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thiết lập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login(username, password);
      setAuthToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F4] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#DFE4DC] rounded-lg overflow-hidden">
        {/* Left Informational Panel */}
        <div className="lg:col-span-5 bg-[#2D5234] text-white p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-[#224028] border border-[#D9B24C]/60 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-[#E6C15A]" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
                Quân Lực
              </span>
            </div>

            <h1 className="mt-8 font-display text-2xl font-bold leading-snug text-white">
              Quản lý Thể lực Quân nhân Nội bộ
            </h1>
            <p className="mt-3 text-sm text-[#DCE5DD] leading-relaxed">
              Hệ thống theo dõi huấn luyện, kiểm tra và xếp loại thể lực theo tiêu chuẩn QĐNDVN.
              Lưu trữ hoàn toàn cục bộ và đồng bộ trực tiếp giữa các máy trong mạng LAN/Wi-Fi.
            </p>
          </div>

          <div className="mt-10 pt-6 border-t border-white/15 space-y-3 text-xs text-[#DCE5DD]">
            <div className="flex items-start gap-2.5">
              <Wifi className="w-4 h-4 text-[#E6C15A] shrink-0 mt-0.5" />
              <span>Chạy 100% nội bộ, không phụ thuộc Internet, không phát sinh chi phí máy chủ.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <UserCheck className="w-4 h-4 text-[#E6C15A] shrink-0 mt-0.5" />
              <span>Phân quyền rõ ràng: Chỉ huy, Cán bộ huấn luyện và Người xem báo cáo.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#E6C15A] shrink-0 mt-0.5" />
              <span>Cơ sở dữ liệu SQLite cục bộ, hỗ trợ sao lưu và khôi phục bằng tệp JSON.</span>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-8 sm:p-10">
          {needsSetup ? (
            <>
              <div className="mb-6">
                <p className="text-xs font-medium text-[#2D5234]">Khởi tạo máy chủ lần đầu</p>
                <h2 className="mt-1 font-display text-xl font-bold text-[#172119]">
                  Thiết lập tài khoản Chỉ huy đơn vị
                </h2>
                <p className="mt-1 text-sm text-[#556358]">
                  Tài khoản này có toàn quyền cấu hình tiêu chuẩn QĐNDVN, cấp tài khoản LAN cho cán bộ và sao lưu dữ liệu.
                </p>
              </div>

              <form onSubmit={handleSetup} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#172119] mb-1">Đơn vị cấp trên</label>
                    <input
                      type="text"
                      value={parentUnitName}
                      onChange={(e) => setParentUnitName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172119] mb-1">Tên đơn vị quản lý</label>
                    <input
                      type="text"
                      value={unitName}
                      onChange={(e) => setUnitName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#172119] mb-1">Quân hàm</label>
                    <input
                      type="text"
                      value={rank}
                      onChange={(e) => setRank(e.target.value)}
                      placeholder="Thiếu tá"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#172119] mb-1">Họ và tên Chỉ huy</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Văn Minh"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Tên đăng nhập</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="chihuy"
                    autoComplete="username"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#172119] mb-1">Mật khẩu (tối thiểu 6 ký tự)</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                      required
                      minLength={6}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172119] mb-1">Xác nhận mật khẩu</label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                      required
                      minLength={6}
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={loadSampleData}
                    onChange={(e) => setLoadSampleData(e.target.checked)}
                    className="mt-0.5 accent-[#2D5234] w-4 h-4 rounded"
                  />
                  <span className="text-xs text-[#556358] leading-relaxed">
                    Khởi tạo sẵn dữ liệu mẫu Tiểu đoàn 1 (3 Đại đội, 6 Trung đội, 24 quân nhân và 2 đợt kiểm tra gần nhất) để kiểm thử ngay.
                  </span>
                </label>

                {error && (
                  <p className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-[#2D5234] hover:bg-[#224028] disabled:opacity-60 text-white text-sm font-semibold rounded transition-colors cursor-pointer"
                >
                  {submitting ? 'Đang khởi tạo cơ sở dữ liệu...' : 'Hoàn tất thiết lập và vào hệ thống'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-6">
                <p className="text-xs text-[#556358]">
                  {initialParentUnitName} · {initialUnitName}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-[#172119]">
                  Đăng nhập hệ thống nội bộ
                </h2>
                <p className="mt-1 text-sm text-[#556358]">
                  Sử dụng tài khoản Chỉ huy, Cán bộ huấn luyện hoặc Người xem do đơn vị cấp phát.
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Tên đăng nhập</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Nhập tên tài khoản"
                    autoComplete="username"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172119] mb-1">Mật khẩu</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#DFE4DC] rounded focus:outline-none focus:border-[#2D5234]"
                    required
                  />
                </div>

                {error && (
                  <p className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-[#2D5234] hover:bg-[#224028] disabled:opacity-60 text-white text-sm font-semibold rounded transition-colors cursor-pointer"
                >
                  {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
