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
  Share,
  Smartphone,
  Sun,
  SunMedium,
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
import {ApiError, api, getAuthToken, setAuthToken} from './lib/api.ts';
import {useOnlineStatus, usePWAInstall} from './lib/usePWAInstall.ts';
import {ROLE_LABELS} from './shared/scoring.ts';
import type {
  AppTheme,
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
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [unitMeta, setUnitMeta] = useState({unitName: '', parentUnitName: ''});
  const [appBuildId, setAppBuildId] = useState<string>('');

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<BootstrapSnapshot | null>(null);
  const [lanInfo, setLanInfo] = useState<LanNetworkInfo | null>(null);
  const [activeClients, setActiveClients] = useState<ConnectedClientInfo[]>([]);
  const [wsConnected, setWsConnected] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedSoldier, setSelectedSoldier] = useState<Soldier | null>(null);
  const [scoringSessionId, setScoringSessionId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [iosInstallModalOpen, setIosInstallModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      const stored = window.localStorage.getItem('tsqcb_theme');
      if (stored === 'dark' || stored === 'sunlight') return stored;
      return 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('sunlight', theme === 'sunlight');
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        'content',
        theme === 'dark' ? '#541312' : theme === 'sunlight' ? '#5B1312' : '#7C1D1B'
      );
    }
    try {
      window.localStorage.setItem('tsqcb_theme', theme);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [theme]);

  const toastTimerRef = useRef<number | null>(null);
  const lastSyncFetchRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const clearClientSession = useCallback((notice?: string) => {
    setAuthToken(null);
    setSessionToken(null);
    setCurrentUser(null);
    setSnapshot(null);
    setSelectedSoldier(null);
    setWsConnected(false);
    if (notice) showToast(notice);
  }, [showToast]);

  const loadAuthStatus = useCallback(async (restoreSavedSession = false) => {
    try {
      const status = await api.authStatus();
      setNeedsSetup(status.needsSetup);
      setUnitMeta({unitName: status.unitName, parentUnitName: status.parentUnitName});
      if (status.buildId) setAppBuildId(status.buildId);

      if (restoreSavedSession && !status.needsSetup) {
        const savedToken = getAuthToken();
        if (savedToken) {
          try {
            const me = await api.authMe();
            setSessionToken(savedToken);
            setCurrentUser(me.user);
          } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
              setAuthToken(null);
            }
          }
        }
      }
    } catch {
      // Keep default state if server momentarily restarts
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    loadAuthStatus(true);
  }, [loadAuthStatus]);

  const fetchAllData = useCallback(async () => {
    try {
      const [boot, lan] = await Promise.all([api.bootstrap(), api.lanInfo()]);
      lastSyncFetchRef.current = Date.now();
      setSnapshot(boot);
      setLanInfo(lan);
      setActiveClients(lan.activeClients);
      setSelectedSoldier((prev) =>
        prev ? boot.soldiers.find((s) => s.id === prev.id) || null : null
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearClientSession('Phiên đăng nhập đã hết hạn hoặc máy chủ vừa khởi động lại. Vui lòng đăng nhập lại.');
        return;
      }
      throw err;
    }
  }, [clearClientSession]);

  useEffect(() => {
    if (currentUser && sessionToken) {
      fetchAllData().catch((err) => {
        showToast(err instanceof Error ? err.message : 'Không thể tải dữ liệu');
      });
    }
  }, [currentUser, sessionToken, fetchAllData, showToast]);

  // Real-time LAN WebSocket Synchronization + iOS Safari foreground wake resync
  useEffect(() => {
    if (!currentUser || !sessionToken) return;

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pongTimeoutTimer: number | null = null;
    let disposed = false;
    let hasConnectedOnce = false;

    const selfDisplayName = currentUser.rank
      ? `${currentUser.rank} ${currentUser.fullName}`
      : currentUser.fullName;

    const clearTimers = () => {
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pongTimeoutTimer) {
        window.clearTimeout(pongTimeoutTimer);
        pongTimeoutTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      clearTimers();
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

      ws.onopen = () => {
        setWsConnected(true);
        ws?.send(JSON.stringify({type: 'auth', token: sessionToken}));
        if (hasConnectedOnce) {
          // Automatically pull any updates missed while iPhone screen was locked / Wi-Fi reconnected
          fetchAllData().catch(() => {});
        }
        hasConnectedOnce = true;
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as SyncEventMessage;
          if (msg.type === 'pong') {
            if (pongTimeoutTimer) {
              window.clearTimeout(pongTimeoutTimer);
              pongTimeoutTimer = null;
            }
            return;
          }
          if (msg.type === 'presence:update' && Array.isArray(msg.activeClients)) {
            setActiveClients(msg.activeClients);
          } else if (msg.type === 'sync:refresh') {
            fetchAllData().catch(() => {});
            const isSelf =
              (msg.actorId && msg.actorId === currentUser.id) ||
              msg.actorName === currentUser.fullName ||
              msg.actorName === selfDisplayName;
            if (msg.summary && msg.actorName && !isSelf) {
              showToast(`Đồng bộ LAN (${msg.actorName}): ${msg.summary}`);
            }
          }
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onclose = (event) => {
        setWsConnected(false);
        clearTimers();
        if (disposed) return;
        if (event.code === 4001) {
          clearClientSession(
            'Phiên đăng nhập đã hết hạn hoặc máy chủ vừa khởi động lại. Vui lòng đăng nhập lại.'
          );
          return;
        }
        reconnectTimer = window.setTimeout(connect, 2500);
      };

      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          // ignore
        }
      };
    };

    const handleResumeSync = () => {
      if (disposed) return;
      if (Date.now() - lastSyncFetchRef.current > 1500) {
        fetchAllData().catch(() => {});
      }
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        connect();
      } else if (ws.readyState === WebSocket.OPEN) {
        // Probe socket health after iOS sleep — force reconnect if half-open
        try {
          ws.send(JSON.stringify({type: 'ping'}));
          if (pongTimeoutTimer) window.clearTimeout(pongTimeoutTimer);
          pongTimeoutTimer = window.setTimeout(() => {
            if (!disposed) {
              try {
                ws?.close();
              } catch {
                // ignore
              }
            }
          }, 4000);
        } catch {
          connect();
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleResumeSync();
      }
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        handleResumeSync();
      }
    };

    connect();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('online', handleResumeSync);

    return () => {
      disposed = true;
      clearTimers();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('online', handleResumeSync);
      ws?.close();
    };
  }, [currentUser, sessionToken, fetchAllData, showToast, clearClientSession]);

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
    clearClientSession();
    setActiveTab('dashboard');
    loadAuthStatus(false);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#F4ECD8] flex items-center justify-center p-4">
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

      {/* Mobile Drawer Navigation — Deep Crimson (Touch-Optimized for iPhone) */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/55 backdrop-blur-[1px]" onClick={() => setMobileNavOpen(false)} />
          <div className="relative w-72 max-w-[84vw] bg-gradient-to-b from-[#7C1D1B] to-[#5B1312] dark:from-[#541312] dark:to-[#350B0A] text-white h-full flex flex-col border-r border-[#4B0E0D] z-10 pt-safe pb-safe">
            <div className="min-h-[64px] px-4 border-b border-white/15 flex items-center justify-between gap-2">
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
                aria-label="Đóng menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#F7E8D0] hover:text-white rounded shrink-0"
              >
                <X className="w-5 h-5" />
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
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-lg transition-colors ${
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

              {isIOS && !isInstalled && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setIosInstallModalOpen(true);
                  }}
                  className="w-full min-h-[44px] mt-3 flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[#F5D67B]/40 bg-black/20 text-[#FFF8E7]"
                >
                  <Smartphone className="w-4 h-4 text-[#F5D67B] shrink-0" />
                  <span className="truncate">Ghim ra Màn hình chính iPhone</span>
                </button>
              )}
            </nav>

            <div className="p-4 border-t border-white/15 space-y-3 bg-[#4F100F]/50">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-[#F7E8D0]/90">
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

              <div className="pt-2.5 border-t border-white/15 flex items-center justify-between gap-2">
                <div className="text-xs min-w-0">
                  <div className="font-semibold text-white truncate">
                    {currentUser.rank} {currentUser.fullName}
                  </div>
                  <div className="text-[#F5D67B]/90 truncate">{ROLE_LABELS[currentUser.role]}</div>
                </div>
                <button
                  onClick={handleLogout}
                  className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs text-[#F7E8D0] hover:text-white font-medium shrink-0 rounded-md hover:bg-white/10"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Đăng xuất
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* iOS Home Screen Install Instructions Modal */}
      {iosInstallModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="fixed inset-0 bg-black/55" onClick={() => setIosInstallModalOpen(false)} />
          <div className="relative z-10 w-full sm:max-w-md bg-white border border-[#DDD0B1] rounded-t-2xl sm:rounded-2xl p-5 pb-safe shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#3A1B12] flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#7C1D1B]" />
                  Ghim ứng dụng lên iPhone / iPad
                </h3>
                <p className="text-xs text-[#6B4E3D] mt-0.5">
                  Mở toàn màn hình ngoài thao trường như ứng dụng cài sẵn, không vướng thanh địa chỉ Safari.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIosInstallModalOpen(false)}
                aria-label="Đóng"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#6B4E3D] hover:bg-[#F4ECD8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs text-[#3A1B12]">
              <li className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#FBF6E8] border border-[#EDE4CE]">
                <span className="w-5 h-5 rounded-full bg-[#7C1D1B] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                  1
                </span>
                <span>
                  Mở địa chỉ mạng LAN bằng trình duyệt <strong>Safari</strong> trên iPhone/iPad.
                </span>
              </li>
              <li className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#FBF6E8] border border-[#EDE4CE]">
                <span className="w-5 h-5 rounded-full bg-[#7C1D1B] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                  2
                </span>
                <span className="flex items-center flex-wrap gap-1">
                  Chạm biểu tượng <strong>Chia sẻ</strong> <Share className="w-3.5 h-3.5 inline text-[#7C1D1B]" /> ở thanh đáy màn hình.
                </span>
              </li>
              <li className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#FBF6E8] border border-[#EDE4CE]">
                <span className="w-5 h-5 rounded-full bg-[#7C1D1B] text-white font-bold flex items-center justify-center shrink-0 text-[11px]">
                  3
                </span>
                <span>
                  Cuộn xuống chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong> rồi bấm <strong>Thêm</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setIosInstallModalOpen(false)}
              className="w-full min-h-[44px] bg-[#7C1D1B] hover:bg-[#5E1312] text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar — Deep Crimson with Official School Emblem, Name, Motto, Contact Info & Theme Switcher */}
        <header className="no-print pt-safe min-h-[64px] lg:min-h-[96px] py-2 lg:py-2.5 bg-gradient-to-r from-[#7C1D1B] to-[#5E1312] dark:from-[#541312] dark:to-[#380C0B] text-white border-b-2 border-[#D4AF37]/80 dark:border-[#D4AF37]/50 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center text-[#F7E8D0] hover:text-white hover:bg-white/10 rounded-lg shrink-0"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
              <img
                src="/assets/aistudio/image_703b6c36.png"
                alt="Logo Trường Sĩ quan Công binh"
                referrerPolicy="no-referrer"
                className="w-10 h-10 sm:w-14 sm:h-14 rounded-full object-contain bg-white keep-light p-0.5 shrink-0 shadow-xs"
              />
              <div className="min-w-0">
                <div className="font-display text-[13.5px] sm:text-[22px] xl:text-[26px] font-bold tracking-[0.025em] sm:tracking-[0.045em] text-white leading-tight truncate">
                  TRƯỜNG SĨ QUAN CÔNG BINH
                </div>
                <div className="mt-0.5 sm:mt-1 text-[9.5px] sm:text-[11px] xl:text-[11.5px] font-semibold tracking-[0.01em] sm:tracking-[0.015em] text-[#F5D67B] leading-snug truncate">
                  KỶ LUẬT - CHÍNH QUY - TINH NHUỆ - HIỆN ĐẠI
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {isInstallable && !isInstalled && (
              <button
                onClick={install}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-[#F5D67B]/45 text-[#FFF8E7] text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#F5D67B]" />
                Cài Desktop App
              </button>
            )}

            {/* Compact 3-Way Theme Cycle on Mobile/Tablet (< lg): Sáng -> Nắng gắt -> Tối */}
            <button
              type="button"
              onClick={() =>
                setTheme((prev) =>
                  prev === 'light' ? 'sunlight' : prev === 'sunlight' ? 'dark' : 'light'
                )
              }
              title="Chuyển đổi giao diện Sáng / Nắng gắt / Tối"
              aria-label="Chuyển đổi giao diện Sáng / Nắng gắt / Tối"
              className="lg:hidden min-h-[40px] inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-black/25 hover:bg-black/35 border border-[#F5D67B]/40 text-[#FFF8E7] text-xs font-medium rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              {theme === 'sunlight' ? (
                <>
                  <SunMedium className="w-3.5 h-3.5 text-[#F5D67B]" />
                  <span>Nắng gắt</span>
                </>
              ) : theme === 'dark' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#F5D67B]" />
                  <span>Tối</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#F5D67B]" />
                  <span>Sáng</span>
                </>
              )}
            </button>

            {/* Desktop Address, Phone & 3-Way Light/Dark/Sunlight Mode Toggle right below */}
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
                aria-label="Chế độ hiển thị Sáng / Tối / Nắng gắt"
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
                <button
                  type="button"
                  onClick={() => setTheme('sunlight')}
                  aria-pressed={theme === 'sunlight'}
                  title="Tương phản cao ngoài trời nắng gắt thao trường"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                    theme === 'sunlight'
                      ? 'bg-[#F5D67B] text-[#4A1210] shadow-xs'
                      : 'text-[#F7E8D0]/85 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <SunMedium className="w-3 h-3 shrink-0" />
                  <span>Nắng gắt</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-3 sm:p-5 lg:p-6 pb-safe w-full">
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
                  activeClients={activeClients}
                  wsConnected={wsConnected}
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
                  initialSessionId={scoringSessionId}
                  wsConnected={wsConnected}
                  onMutated={fetchAllData}
                  onToast={showToast}
                />
              )}

              {activeTab === 'schedule' && (
                <ScheduleView
                  data={snapshot}
                  currentUser={currentUser}
                  onMutated={fetchAllData}
                  onOpenScoring={(sesId) => {
                    if (sesId) setScoringSessionId(sesId);
                    setActiveTab('scoring');
                  }}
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
                <AnalyticsReportsView
                  data={snapshot}
                  onSelectSoldier={(s) => {
                    setSelectedSoldier(s);
                    setActiveTab('roster');
                  }}
                  onToast={showToast}
                />
              )}

              {activeTab === 'settings' && (
                <AdminLanView
                  data={snapshot}
                  currentUser={currentUser}
                  lanInfo={lanInfo}
                  activeClients={activeClients}
                  wsConnected={wsConnected}
                  appBuildId={appBuildId}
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
