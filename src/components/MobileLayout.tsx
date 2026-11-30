import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PenTool,
  Presentation,
  Repeat,
  ScanText,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { OmniDocLogo } from './OmniDocLogo';
import { DirectUpdateInfo } from '../services/appUpdateService';
import { applyThemeMode, getStoredThemeMode, setStoredThemeMode, ThemeMode } from '../theme/designTokens';
import { MobileSubView, MobileTab } from '../types';

export interface MobileLayoutProps {
  activeTab: MobileTab;
  subView: MobileSubView;
  title: string;
  subtitle?: string;
  isOnline: boolean;
  unreadNotifications: number;
  toast: { type: 'info' | 'success' | 'error'; message: string } | null;
  updateBanner?: DirectUpdateInfo | null;
  onApplyUpdate?: () => void;
  onDismissUpdate?: () => void;
  drawerOpen?: boolean;
  onDrawerOpenChange?: (open: boolean) => void;
  userSummary?: {
    fullName?: string;
    email?: string;
    role?: string;
    planTier?: string;
  };
  isAdmin?: boolean;
  onDismissToast: () => void;
  onSelectTab: (tab: MobileTab) => void;
  onOpenSubView?: (view: MobileSubView) => void;
  onLogout?: () => void;
  onBack: () => void;
  onOpenNotifications: () => void;
  children: React.ReactNode;
}

export const PRIMARY_NAV_ITEMS: Array<{
  id: MobileTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'documents', label: 'Documents', icon: FolderOpen },
  { id: 'tools', label: 'Tools', icon: Layers },
  { id: 'workspace', label: 'Workspace', icon: Users },
  { id: 'profile', label: 'Profile', icon: User },
];

export const MobileLayout: React.FC<MobileLayoutProps> = ({
  activeTab,
  subView,
  title,
  subtitle,
  isOnline,
  unreadNotifications,
  toast,
  updateBanner,
  onApplyUpdate,
  onDismissUpdate,
  drawerOpen,
  onDrawerOpenChange,
  userSummary,
  isAdmin = false,
  onDismissToast,
  onSelectTab,
  onOpenSubView,
  onLogout,
  onBack,
  onOpenNotifications,
  children,
}) => {
  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getStoredThemeMode());

  const isDrawerOpen = drawerOpen ?? internalDrawerOpen;
  const setDrawerOpen = (next: boolean) => {
    setInternalDrawerOpen(next);
    onDrawerOpenChange?.(next);
  };

  useEffect(() => {
    if (!isDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleToggleTheme = () => {
    const next: ThemeMode = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(next);
    setStoredThemeMode(next);
    applyThemeMode(next);
  };

  const handleDrawerTab = (tab: MobileTab) => {
    setDrawerOpen(false);
    onSelectTab(tab);
  };

  const handleDrawerSubView = (view: MobileSubView) => {
    setDrawerOpen(false);
    onOpenSubView?.(view);
  };

  const studioShortcuts: Array<{
    id: Exclude<MobileSubView, 'none'>;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    { id: 'pdf_studio', label: 'PDF Studio', icon: FileText, accent: 'text-rose-400' },
    { id: 'word_studio', label: 'Word Studio', icon: PenTool, accent: 'text-sky-400' },
    { id: 'slides_studio', label: 'Slides Studio', icon: Presentation, accent: 'text-amber-400' },
    { id: 'sheets_studio', label: 'Sheets Studio', icon: FileSpreadsheet, accent: 'text-emerald-400' },
    { id: 'conversion_studio', label: 'Conversion Studio', icon: Repeat, accent: 'text-sky-300' },
    { id: 'ocr_studio', label: 'OCR & Image Studio', icon: ScanText, accent: 'text-cyan-300' },
    { id: 'ai_assistant', label: 'AI Assistant', icon: Sparkles, accent: 'text-blue-400' },
  ];

  const accountShortcuts: Array<{
    id: Exclude<MobileSubView, 'none'>;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'history', label: 'Document History', icon: Clock },
    { id: 'notifications', label: 'Notifications Center', icon: Bell },
    { id: 'settings', label: 'Settings & Theme', icon: Settings },
  ];

  return (
    <div className="flex flex-col h-full omnidoc-canvas text-[var(--text-primary)] select-none overflow-x-hidden">
      {/* Top App Bar */}
      <header className="pt-safe px-3.5 pb-2.5 glass-topbar flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          {subView !== 'none' ? (
            <button
              type="button"
              onClick={onBack}
              className="min-w-[44px] min-h-[44px] -ml-1 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:bg-white/10 transition-colors"
              aria-label="Go back"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          ) : (
            <div className="pl-0.5 shrink-0">
              <OmniDocLogo size={30} />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-[15px] font-bold tracking-tight truncate leading-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[11px] text-[var(--text-secondary)] truncate leading-tight mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold border ${
              isOnline
                ? 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25'
                : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
            }`}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span>{isOnline ? 'Online' : 'Offline'}</span>
          </span>

          <button
            type="button"
            onClick={onOpenNotifications}
            className="relative min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center glass-pill text-[var(--text-primary)] active:scale-95 transition-transform"
            aria-label={
              unreadNotifications > 0
                ? `Notifications (${unreadNotifications} unread)`
                : 'Notifications'
            }
          >
            <Bell className="w-[18px] h-[18px]" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow">
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center glass-pill text-[var(--text-primary)] active:scale-95 transition-transform"
            aria-label="Open navigation menu"
          >
            <Menu className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* Slide-over Navigation Drawer */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
          role="presentation"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="w-[82vw] max-w-[320px] h-full glass-card border-l border-white/15 flex flex-col pt-safe pb-safe shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
              <OmniDocLogo size={30} showText subtitle="Mobile Workspace" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {userSummary?.email && (
              <div className="mx-3 mt-3 p-3 rounded-2xl glass-liquid space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold truncate">{userSummary.fullName || 'OmniDoc User'}</p>
                  {userSummary.planTier && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase glass-pill-active">
                      {userSummary.planTier}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">{userSummary.email}</p>
              </div>
            )}

            <div className="p-3 space-y-4 flex-1">
              <div className="space-y-1">
                <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Primary Sections
                </p>
                {PRIMARY_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                  const active = activeTab === id && subView === 'none';
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleDrawerTab(id)}
                      className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all ${
                        active
                          ? 'glass-pill-active'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {onOpenSubView && (
                <>
                  <div className="space-y-1">
                    <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Document Studios
                    </p>
                    {studioShortcuts.map(({ id, label, icon: Icon, accent }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleDrawerSubView(id)}
                        className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium transition-all ${
                          subView === id
                            ? 'glass-pill-active'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${accent}`} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Activity &amp; Account
                    </p>
                    {accountShortcuts.map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleDrawerSubView(id)}
                        className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium transition-all ${
                          subView === id
                            ? 'glass-pill-active'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0 text-sky-400" />
                        <span>{label}</span>
                      </button>
                    ))}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDrawerSubView('admin')}
                        className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/10"
                      >
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>Admin Console</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="p-3 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={handleToggleTheme}
                className="w-full min-h-[44px] px-3 rounded-xl glass-btn-secondary flex items-center justify-between text-xs"
              >
                <span className="flex items-center gap-2">
                  {themeMode === 'light' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-400" />}
                  <span>Appearance</span>
                </span>
                <span className="uppercase text-[10px] font-bold text-sky-400">
                  {themeMode === 'light' ? 'Light' : 'Dark'}
                </span>
              </button>

              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onLogout();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-300 flex items-center justify-center gap-2 text-xs font-semibold"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Direct In-App Update Banner */}
      {updateBanner?.updateAvailable && (
        <div
          role="region"
          aria-label="App update available"
          className="mx-4 mt-2.5 px-3.5 py-2.5 rounded-xl glass-liquid border border-sky-400/40 flex items-center justify-between gap-2 shrink-0"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-sky-300 truncate">
              Update Available · v{updateBanner.latestVersion}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {updateBanner.deliveryMode === 'signed_apk_install'
                ? 'Signed Android APK update ready to install'
                : 'New cloud build pushed — tap to apply directly'}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onApplyUpdate && (
              <button
                type="button"
                onClick={onApplyUpdate}
                className="min-h-[36px] px-3 rounded-lg glass-btn-primary text-[11px] font-bold whitespace-nowrap"
              >
                Update Now
              </button>
            )}
            {onDismissUpdate && (
              <button
                type="button"
                onClick={onDismissUpdate}
                aria-label="Dismiss update banner"
                className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`mx-4 mt-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border flex items-center justify-between gap-2 shrink-0 ${
            toast.type === 'error'
              ? 'bg-rose-950/85 border-rose-500/45 text-rose-100'
              : toast.type === 'success'
              ? 'bg-emerald-950/85 border-emerald-500/45 text-emerald-100'
              : 'glass-card text-[var(--text-primary)]'
          }`}
        >
          <span className="leading-snug flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={onDismissToast}
            aria-label="Dismiss notification"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-current opacity-80 hover:opacity-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Scrollable Viewport */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 space-y-4">{children}</main>

      {/* Website-Aligned 5-Tab Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="pb-safe glass-bottomnav px-1.5 pt-1.5 grid grid-cols-5 gap-1 shrink-0"
      >
        {PRIMARY_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id && subView === 'none';
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all ${
                active
                  ? 'glass-pill-active font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="text-[11px] mt-1 leading-none truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
