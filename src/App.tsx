import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  BarChart3,
  Calendar,
  ClipboardEdit,
  Download,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Phone,
  Settings,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {AdminLanView} from './components/AdminLanView.tsx';
import {AnalyticsReportsView} from './components/AnalyticsReportsView.tsx';
import {AuthGate} from './components/AuthGate.tsx';
import {DashboardView} from './components/DashboardView.tsx';
import {HealthView} from './components/HealthView.tsx';
import {QuickScoreView} from './components/QuickScoreView.tsx';
import {RosterView} from './components/RosterView.tsx';
import {ScheduleView} from './components/ScheduleView.tsx';
import {api, setAuthToken} from './lib/api.ts';
import {useOnlineStatus, usePWAInstall} from './lib/usePWAInstall.ts';
import {ROLE_LABELS} from './shared/scoring.ts';
import type {
  AuthUser,
  BootstrapSnapshot,
  ConnectedClientInfo,
  LanNetworkInfo,
  Soldier,
  SyncEventMessage,
} from './shared/types.ts';

type NavTab = 'dashboard' | 'roster' | 'scoring' | 'schedule' | 'health' | 'analytics' | 'settings';

const NAV_ITEMS: Array<{id: NavTab; label: string; icon: React.ComponentType<{className?: string}>}> = [
  {id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard},
  {id: 'roster', label: 'Hồ sơ quân nhân', icon: Users},
  {id: 'scoring', label: 'Nhập điểm nhanh', icon: ClipboardEdit},
  {id: 'schedule', label: 'Lịch kiểm tra', icon: Calendar},
  {id: 'health', label: 'Sổ sức khỏe', icon: HeartPulse},
  {id: 'analytics', label: 'Phân tích & Báo cáo', icon: BarChart3},
  {id: 'settings', label: 'Cài đặt & Sao lưu', icon: Settings},
];

export default function App() {
  const isOnline = useOnlineStatus();
  const {isInstallable, isInstalled, install} = usePWAInstall();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [unitMeta, setUnitMeta] = useState({unitName: '', parentUnitName: ''});

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<BootstrapSnapshot | null>(null);
  const [lanInfo, setLanInfo] = useState<LanNetworkInfo | null>(null);
  const [activeClients, setActiveClients] = useState<ConnectedClientInfo[]>([]);
  const [wsConnected, setWsConnected] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedSoldier, setSelectedSoldier] = useState<Soldier | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return window.localStorage.getItem('tsqcb_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('tsqcb_theme', theme);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [theme]);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const loadAuthStatus = useCallback(async () => {
    try {
      const status = await api.authStatus();
      setNeedsSetup(status.needsSetup);
      setUnitMeta({unitName: status.unitName, parentUnitName: status.parentUnitName});
    } catch {
      // Keep default state if server momentarily restarts
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  const fetchAllData = useCallback(async () => {
    const [boot, lan] = await Promise.all([api.bootstrap(), api.lanInfo()]);
    setSnapshot(boot);
    setLanInfo(lan);
    setActiveClients(lan.activeClients);
    setSelectedSoldier((prev) =>
      prev ? boot.soldiers.find((s) => s.id === prev.id) || null : null
    );
  }, []);

  useEffect(() => {
    if (currentUser && sessionToken) {
      fetchAllData().catch((err) => {
        showToast(err instanceof Error ? err.message : 'Không thể tải dữ liệu');
      });
    }
  }, [currentUser, sessionToken, fetchAllData, showToast]);

  // Real-time LAN WebSocket Synchronization
  useEffect(() => {
    if (!currentUser || !sessionToken) return;

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

      ws.onopen = () => {
        setWsConnected(true);
        ws?.send(JSON.stringify({type: 'auth', token: sessionToken}));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as SyncEventMessage;
          if (msg.type === 'presence:update' && Array.isArray(msg.activeClients)) {
            setActiveClients(msg.activeClients);
          } else if (msg.type === 'sync:refresh') {
            fetchAllData().catch(() => {});
            if (msg.summary && msg.actorName && msg.actorName !== currentUser.fullName) {
              showToast(`Đồng bộ LAN (${msg.actorName}): ${msg.summary}`);
            }
          }
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 3000);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [currentUser, sessionToken, fetchAllData, showToast]);

  const handleAuthenticated = (user: AuthUser, token: string) => {
    setAuthToken(token);
    setSessionToken(token);
    setCurrentUser(user);
    setNeedsSetup(false);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setSessionToken(null);
    setCurrentUser(null);
    setSnapshot(null);
    setSelectedSoldier(null);
    setActiveTab('dashboard');
    loadAuthStatus();
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#F4ECD8] flex items-center justify-center">
        <div className="text-sm text-[#6B4E3D]">Đang kết nối máy chủ cục bộ...</div>
      </div>
    );
  }

  if (!currentUser || !sessionToken) {
    return (
      <AuthGate
        needsSetup={needsSetup}
        initialUnitName={unitMeta.unitName}
        initialParentUnitName={unitMeta.parentUnitName}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const canEdit = currentUser.role === 'commander' || currentUser.role === 'officer';
  const unitDisplayName = snapshot?.settings.unitName || unitMeta.unitName || 'Đơn vị';

  return (
    <div className="min-h-screen bg-[#F4ECD8] flex">
      {/* Desktop Left Sidebar (240px) — Deep Crimson */}
      <aside className="no-print hidden lg:flex lg:flex-col w-60 shrink-0 bg-gradient-to-b from-[#7C1D1B] to-[#5B1312] dark:from-[#541312] dark:to-[#350B0A] text-white border-r border-[#4B0E0D] dark:border-[#2A0808] min-h-screen sticky top-0 h-screen">
        <div className="h-[96px] px-4 border-b border-white/15 flex flex-col justify-center">
          <span className="font-display text-sm font-bold text-white tracking-tight leading-snug truncate">
            Quản lý thể lực quân nhân
          </span>
          <span className="text-[11px] font-medium text-[#F5D67B] leading-snug mt-0.5 truncate">
            {unitDisplayName}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#F5D67B] text-[#4A1210] font-semibold shadow-xs'
                    : 'text-[#F7E8D0] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Live LAN Sync Status + Account Footer */}
        <div className="p-4 border-t border-white/15 space-y-3 bg-[#4F100F]/45">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-[#F7E8D0]/85">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  wsConnected ? 'bg-[#4ADE80]' : 'bg-[#FBBF24]'
                }`}
              />
              {wsConnected ? 'Đồng bộ LAN' : 'Đang kết nối lại'}
            </span>
            <span className="font-mono tabular-nums text-[#F5D67B]">
              {Math.max(1, activeClients.length)} máy
            </span>
          </div>

          <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {currentUser.rank} {currentUser.fullName}
              </p>
              <p className="text-[11px] text-[#F5D67B]/90 truncate">
                {ROLE_LABELS[currentUser.role]}
              </p>
            </div>
            <button
              onClick={handleLogout}
              title="Đăng xuất"
              className="p-1.5 text-[#F7E8D0]/80 hover:text-white hover:bg-white/15 rounded transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Navigation — Deep Crimson */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative w-64 max-w-[80vw] bg-gradient-to-b from-[#7C1D1B] to-[#5B1312] text-white h-full flex flex-col border-r border-[#4B0E0D] z-10">
            <div className="h-16 px-4 border-b border-white/15 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-white leading-snug truncate">
                  Quản lý thể lực quân nhân
                </div>
                <div className="text-[11px] font-medium text-[#F5D67B] leading-snug mt-0.5 truncate">
                  {unitDisplayName}
                </div>
              </div>
              <button
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-[#F7E8D0] hover:text-white rounded shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded transition-colors ${
                      active
                        ? 'bg-[#F5D67B] text-[#4A1210] font-semibold'
                        : 'text-[#F7E8D0] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/15 flex items-center justify-between bg-[#4F100F]/45">
              <div className="text-xs min-w-0">
                <div className="font-semibold text-white truncate">{currentUser.fullName}</div>
                <div className="text-[#F5D67B]/90 truncate">{ROLE_LABELS[currentUser.role]}</div>
              </div>
              <button
                onClick={handleLogout}
                className="text-xs text-[#F7E8D0] hover:text-white font-medium shrink-0"
              >
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar — Deep Crimson with Official School Emblem, Name, Motto, Contact Info & Theme Switcher */}
        <header className="no-print min-h-[96px] py-2.5 bg-gradient-to-r from-[#7C1D1B] to-[#5E1312] dark:from-[#541312] dark:to-[#380C0B] text-white border-b-2 border-[#D4AF37]/80 dark:border-[#D4AF37]/50 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-[#F7E8D0] hover:text-white hover:bg-white/10 rounded shrink-0"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src="/assets/aistudio/image_703b6c36.png"
                alt="Logo Trường Sĩ quan Công binh"
                referrerPolicy="no-referrer"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-contain bg-white keep-light p-0.5 shrink-0 shadow-xs"
              />
              <div className="min-w-0">
                <div className="font-display text-lg sm:text-[22px] xl:text-[26px] font-bold tracking-[0.045em] text-white leading-tight whitespace-nowrap">
                  TRƯỜNG SĨ QUAN CÔNG BINH
                </div>
                <div className="mt-1 text-[10px] sm:text-[11px] xl:text-[11.5px] font-semibold tracking-[0.015em] text-[#F5D67B] leading-snug whitespace-nowrap">
                  KỶ LUẬT - CHÍNH QUY - TINH NHUỆ - HIỆN ĐẠI
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {isInstallable && !isInstalled && (
              <button
                onClick={install}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-[#F5D67B]/45 text-[#FFF8E7] text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#F5D67B]" />
                Cài Desktop App
              </button>
            )}

            {/* Compact Light/Dark Switcher on Mobile/Tablet (< lg) */}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              title={theme === 'dark' ? 'Chuyển sang chế độ Sáng' : 'Chuyển sang chế độ Tối'}
              aria-label="Chuyển đổi giao diện Sáng / Tối"
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-black/25 hover:bg-black/35 border border-[#F5D67B]/40 text-[#FFF8E7] text-xs font-medium rounded-md transition-colors shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#F5D67B]" />
                  <span>Sáng</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#F5D67B]" />
                  <span>Tối</span>
                </>
              )}
            </button>

            {/* Desktop Address, Phone & Light/Dark Mode Toggle right below */}
            <div className="hidden lg:flex flex-col items-end justify-center gap-1 text-right">
              <div className="flex items-center gap-1.5 text-xs xl:text-[13px] font-medium text-white leading-snug whitespace-nowrap">
                <MapPin className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
                <span>229B Bạch Đằng, Phường Thủ Dầu Một, Thành phố Hồ Chí Minh</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs xl:text-[13px] font-semibold text-white leading-snug whitespace-nowrap font-mono tabular-nums">
                <Phone className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
                <span>(0274) 3859 632</span>
              </div>
              <div
                className="mt-0.5 inline-flex items-center gap-0.5 bg-black/25 border border-[#F5D67B]/35 rounded-md p-0.5"
                role="group"
                aria-label="Chế độ hiển thị Sáng / Tối"
              >
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  aria-pressed={theme === 'light'}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                    theme === 'light'
                      ? 'bg-[#F5D67B] text-[#4A1210] shadow-xs'
                      : 'text-[#F7E8D0]/85 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Sun className="w-3 h-3 shrink-0" />
                  <span>Sáng</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  aria-pressed={theme === 'dark'}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                    theme === 'dark'
                      ? 'bg-[#F5D67B] text-[#4A1210] shadow-xs'
                      : 'text-[#F7E8D0]/85 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Moon className="w-3 h-3 shrink-0" />
                  <span>Tối</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-5 lg:p-6 w-full">
          {!snapshot ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 bg-white border border-[#DDD0B1] rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-72 bg-white border border-[#DDD0B1] rounded-lg animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  data={snapshot}
                  canEdit={canEdit}
                  onNavigate={(tab) => setActiveTab(tab as NavTab)}
                  onSelectSoldier={(s) => {
                    setSelectedSoldier(s);
                    setActiveTab('roster');
                  }}
                />
              )}

              {activeTab === 'roster' && (
                <RosterView
                  data={snapshot}
                  currentUser={currentUser}
                  selectedSoldier={selectedSoldier}
                  onSelectSoldier={setSelectedSoldier}
                  onMutated={fetchAllData}
                  onToast={showToast}
                />
              )}

              {activeTab === 'scoring' && (
                <QuickScoreView
                  data={snapshot}
                  currentUser={currentUser}
                  onMutated={fetchAllData}
                  onToast={showToast}
                />
              )}

              {activeTab === 'schedule' && (
                <ScheduleView
                  data={snapshot}
                  currentUser={currentUser}
                  onMutated={fetchAllData}
                  onOpenScoring={() => setActiveTab('scoring')}
                  onToast={showToast}
                />
              )}

              {activeTab === 'health' && (
                <HealthView
                  data={snapshot}
                  currentUser={currentUser}
                  onMutated={fetchAllData}
                  onToast={showToast}
                />
              )}

              {activeTab === 'analytics' && (
                <AnalyticsReportsView data={snapshot} onToast={showToast} />
              )}

              {activeTab === 'settings' && (
                <AdminLanView
                  data={snapshot}
                  currentUser={currentUser}
                  lanInfo={lanInfo}
                  activeClients={activeClients}
                  wsConnected={wsConnected}
                  onMutated={fetchAllData}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded bg-[#9A6700] px-3.5 py-2 text-xs font-medium text-white shadow-md">
          <WifiOff className="w-3.5 h-3.5" />
          Mất kết nối mạng nội bộ — Đang hiển thị giao diện lưu đệm
        </div>
      )}

      {/* Real-time Sync & Action Toast */}
      {toast && (
        <div className="no-print fixed bottom-4 right-4 z-50 max-w-sm bg-[#3A1B12] text-white text-xs font-medium px-4 py-2.5 rounded shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
