import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  Clock,
  CreditCard,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitBranch,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Plus,
  Presentation,
  Repeat,
  ScanText,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  User,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { SoulframeMark } from './AuronBrand';
import { OmniDocLogo } from './OmniDocLogo';
import { AURON_BRAND } from '../services/brandConfig';
import { DirectUpdateInfo } from '../services/appUpdateService';
import {
  applyThemeMode,
  getStoredThemeMode,
  MobileLayoutVariant,
  setStoredThemeMode,
  ThemeMode,
  useLayoutVariant,
} from '../theme/designTokens';
import { MobileSubView, MobileTab } from '../types';

export interface MobileLayoutProps {
  activeTab: MobileTab;
  subView: MobileSubView;
  title: string;
  subtitle?: string;
  layoutVariant?: MobileLayoutVariant;
  isOnline: boolean;
  unreadNotifications: number;
  toast: { type: 'info' | 'success' | 'error'; message: string } | null;
  updateBanner?: DirectUpdateInfo | null;
  announcementBanner?: string | null;
  onDismissAnnouncement?: () => void;
  maintenanceBanner?: string | null;
  onOpenCommandPalette?: () => void;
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

const STUDIO_SHORTCUTS: Array<{
  id: Exclude<MobileSubView, 'none'>;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}> = [
  { id: 'pdf_studio', label: 'PDF Studio', shortLabel: 'PDF', icon: FileText, accent: 'text-rose-400' },
  { id: 'ai_pdf_studio', label: 'AI PDF Studio', shortLabel: 'AI PDF', icon: Sparkles, accent: 'text-sky-300' },
  { id: 'word_studio', label: 'Word Studio', shortLabel: 'Word', icon: PenTool, accent: 'text-sky-400' },
  { id: 'slides_studio', label: 'Slides Studio', shortLabel: 'Slides', icon: Presentation, accent: 'text-amber-400' },
  { id: 'sheets_studio', label: 'Sheets Studio', shortLabel: 'Sheets', icon: FileSpreadsheet, accent: 'text-emerald-400' },
  { id: 'conversion_studio', label: 'Conversion Studio', shortLabel: 'Convert', icon: Repeat, accent: 'text-sky-300' },
  { id: 'ocr_studio', label: 'OCR & Image Studio', shortLabel: 'OCR', icon: ScanText, accent: 'text-cyan-300' },
  { id: 'templates_hub', label: 'Templates Gallery', shortLabel: 'Templates', icon: Layers, accent: 'text-indigo-300' },
  { id: 'omni_tools', label: 'Utility Tools', shortLabel: 'Tools', icon: Wrench, accent: 'text-cyan-300' },
  { id: 'intelligence_hub', label: 'Intelligence & Labs', shortLabel: 'Labs', icon: Sparkles, accent: 'text-emerald-300' },
  { id: 'workflow_studio', label: 'Workflow Pipelines', shortLabel: 'Workflows', icon: GitBranch, accent: 'text-amber-300' },
  { id: 'ai_assistant', label: 'AI Assistant', shortLabel: 'AI', icon: Sparkles, accent: 'text-blue-400' },
];

const ACCOUNT_SHORTCUTS: Array<{
  id: Exclude<MobileSubView, 'none'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'plans', label: 'Plans & Quotas', icon: CreditCard },
  { id: 'history', label: 'Document History', icon: Clock },
  { id: 'notifications', label: 'Notifications Center', icon: Bell },
  { id: 'settings', label: 'Settings & Layout', icon: Settings },
];

export const MobileLayout: React.FC<MobileLayoutProps> = ({
  activeTab,
  subView,
  title,
  subtitle,
  layoutVariant: propLayoutVariant,
  isOnline,
  unreadNotifications,
  toast,
  updateBanner,
  announcementBanner,
  onDismissAnnouncement,
  maintenanceBanner,
  onOpenCommandPalette,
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
  const storedLayoutVariant = useLayoutVariant();
  const layoutVariant = propLayoutVariant ?? storedLayoutVariant;

  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);
  const [proRailExpanded, setProRailExpanded] = useState(false);
  const [creativeHubOpen, setCreativeHubOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getStoredThemeMode());

  const isDrawerOpen = drawerOpen ?? internalDrawerOpen;
  const setDrawerOpen = (next: boolean) => {
    setInternalDrawerOpen(next);
    onDrawerOpenChange?.(next);
  };

  useEffect(() => {
    if (!isDrawerOpen && !creativeHubOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setCreativeHubOpen(false);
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
    setCreativeHubOpen(false);
    onSelectTab(tab);
  };

  const handleDrawerSubView = (view: MobileSubView) => {
    setDrawerOpen(false);
    setCreativeHubOpen(false);
    onOpenSubView?.(view);
  };

  const statusBanners = (
    <>
      {/* Global Admin Announcement Banner */}
      {announcementBanner && announcementBanner.trim() && (
        <div
          role="region"
          aria-label="Global announcement"
          className="mx-3 mt-2 px-3.5 py-2.5 rounded-xl bg-sky-950/80 border border-sky-400/35 flex items-center justify-between gap-2 shrink-0"
        >
          <p className="text-[11px] font-medium text-sky-100 leading-snug flex-1">
            <span className="font-bold uppercase text-sky-300 mr-1.5">Notice:</span>
            {announcementBanner}
          </p>
          {onDismissAnnouncement && (
            <button
              type="button"
              onClick={onDismissAnnouncement}
              aria-label="Dismiss announcement"
              className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-sky-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Maintenance Notice Banner */}
      {maintenanceBanner && maintenanceBanner.trim() && (
        <div
          role="status"
          aria-label="Maintenance notice"
          className="mx-3 mt-2 px-3.5 py-2.5 rounded-xl bg-amber-950/80 border border-amber-400/40 text-[11px] font-medium text-amber-100 shrink-0"
        >
          <span className="font-bold uppercase text-amber-300 mr-1.5">Maintenance:</span>
          {maintenanceBanner}
        </div>
      )}

      {/* Direct In-App Update Banner */}
      {updateBanner?.updateAvailable && (
        <div
          role="region"
          aria-label="App update available"
          className="mx-3 mt-2 px-3.5 py-2.5 rounded-xl glass-liquid border border-sky-400/40 flex items-center justify-between gap-2 shrink-0"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-sky-300 truncate">
              Update Available · v{updateBanner.latestVersion}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {updateBanner.forceUpdate
                ? 'Mandatory security update — tap to review & install'
                : updateBanner.deliveryMode === 'signed_apk_install'
                ? 'Signed Android APK update ready — tap to install'
                : updateBanner.deliveryMode === 'play_store'
                ? 'Google Play update ready to install'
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
            {onDismissUpdate && !updateBanner.forceUpdate && (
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
          className={`mx-3 mt-2 px-3.5 py-2.5 rounded-xl text-xs font-medium border flex items-center justify-between gap-2 shrink-0 ${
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
    </>
  );

  const notificationAndMenuButtons = (compact = false) => (
    <div className="flex items-center gap-1.5 shrink-0">
      <span
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold border ${
          isOnline
            ? 'bg-emerald-500/12 text-emerald-400 border-emerald-400/25'
            : 'bg-amber-500/15 text-amber-400 border-amber-400/30'
        }`}
      >
        {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
        {!compact && <span>{isOnline ? 'Online' : 'Offline'}</span>}
      </span>

      {onOpenCommandPalette && (
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center glass-pill text-[var(--text-primary)] active:scale-95 transition-transform"
          aria-label="Quick search"
        >
          <Search className="w-[17px] h-[17px]" />
        </button>
      )}

      <button
        type="button"
        onClick={onOpenNotifications}
        className="relative min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center glass-pill text-[var(--text-primary)] active:scale-95 transition-transform"
        aria-label={unreadNotifications > 0 ? `Notifications (${unreadNotifications} unread)` : 'Notifications'}
      >
        <Bell className="w-[17px] h-[17px]" />
        {unreadNotifications > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow">
            {unreadNotifications > 99 ? '99+' : unreadNotifications}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center glass-pill text-[var(--text-primary)] active:scale-95 transition-transform"
        aria-label="Open navigation menu"
      >
        <Menu className="w-[17px] h-[17px]" />
      </button>
    </div>
  );

  const slideOverDrawer = isDrawerOpen && (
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
          <OmniDocLogo size={30} showText subtitle={AURON_BRAND.techCategory} />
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
              <p className="text-sm font-bold truncate">{userSummary.fullName || 'AURON User'}</p>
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
                {STUDIO_SHORTCUTS.map(({ id, label, icon: Icon, accent }) => (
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
                {ACCOUNT_SHORTCUTS.map(({ id, label, icon: Icon }) => (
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
                    className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-amber-400 hover:bg-amber-500/10"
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
              {themeMode === 'light' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-sky-400" />
              )}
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
              className="w-full min-h-[44px] px-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-400 flex items-center justify-center gap-2 text-xs font-semibold"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          )}

          <div className="pt-1 flex items-center justify-center">
            <SoulframeMark size={13} showPrefix />
          </div>
        </div>
      </aside>
    </div>
  );

  // ═══════════════════════════════════════════════════════════
  // LAYOUT 1: MINIMAL — Borderless header + TOP underline tabs
  // ═══════════════════════════════════════════════════════════
  if (layoutVariant === 'minimal') {
    return (
      <div
        data-layout-shell="minimal"
        className="flex flex-col h-full omnidoc-canvas text-[var(--text-primary)] select-none overflow-x-hidden"
      >
        <header className="pt-safe px-4 pb-1 glass-topbar shrink-0 z-20">
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              {subView !== 'none' && (
                <button
                  type="button"
                  onClick={onBack}
                  className="min-w-[40px] min-h-[40px] -ml-1 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  aria-label="Go back"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              <div className="min-w-0">
                <h1 className="font-display text-lg font-semibold tracking-tight truncate">{title}</h1>
                {subtitle && <p className="text-[11px] text-[var(--text-muted)] truncate">{subtitle}</p>}
              </div>
            </div>
            {notificationAndMenuButtons(true)}
          </div>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar -mx-1 px-1"
          >
            {PRIMARY_NAV_ITEMS.map(({ id, label }) => {
              const active = activeTab === id && subView === 'none';
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`shrink-0 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[var(--text-primary)] text-[var(--text-primary)] font-semibold'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        </header>

        {slideOverDrawer}
        {statusBanners}

        <main className="flex-1 overflow-y-auto overflow-x-hidden px-5 py-5 space-y-5">{children}</main>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // LAYOUT 3: PROFESSIONAL — Left collapsible navigation rail
  // ═══════════════════════════════════════════════════════════
  if (layoutVariant === 'professional') {
    return (
      <div
        data-layout-shell="professional"
        className="flex h-full omnidoc-canvas text-[var(--text-primary)] select-none overflow-hidden"
      >
        <aside
          aria-label="Workspace rail"
          className={`pro-rail shrink-0 flex flex-col pt-safe pb-safe transition-all duration-200 z-20 ${
            proRailExpanded ? 'w-48' : 'w-14'
          }`}
        >
          <div className="px-2 pb-2 flex items-center justify-between border-b border-white/10">
            <button
              type="button"
              onClick={() => setProRailExpanded((v) => !v)}
              aria-label={proRailExpanded ? 'Collapse navigation rail' : 'Expand navigation rail'}
              className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5"
            >
              {proRailExpanded ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
            {proRailExpanded && <OmniDocLogo size={24} />}
          </div>

          <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto py-2 px-1.5 space-y-1">
            {PRIMARY_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id && subView === 'none';
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  title={label}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[42px] px-2.5 rounded-lg flex items-center gap-2.5 text-xs transition-colors ${
                    proRailExpanded ? 'justify-start' : 'justify-center'
                  } ${
                    active
                      ? 'glass-pill-active font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {proRailExpanded && <span className="truncate">{label}</span>}
                </button>
              );
            })}

            {onOpenSubView && (
              <div className="pt-2 mt-2 border-t border-white/10 space-y-1">
                {STUDIO_SHORTCUTS.slice(0, 6).map(({ id, shortLabel, label, icon: Icon, accent }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleDrawerSubView(id)}
                    title={label}
                    aria-label={label}
                    className={`w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2.5 text-[11px] transition-colors ${
                      proRailExpanded ? 'justify-start' : 'justify-center'
                    } ${
                      subView === id
                        ? 'glass-pill-active font-semibold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/5'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${accent}`} />
                    {proRailExpanded && <span className="truncate">{shortLabel}</span>}
                  </button>
                ))}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDrawerSubView('admin')}
                    title="Admin Console"
                    aria-label="Admin Console"
                    className={`w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2.5 text-[11px] text-amber-400 hover:bg-amber-500/10 ${
                      proRailExpanded ? 'justify-start' : 'justify-center'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    {proRailExpanded && <span className="truncate">Admin</span>}
                  </button>
                )}
              </div>
            )}
          </nav>
        </aside>

        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          <header className="pt-safe px-3 pb-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              {subView !== 'none' && (
                <button
                  type="button"
                  onClick={onBack}
                  className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  aria-label="Go back"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              <div className="min-w-0">
                <p className="text-[10px] font-mono-code uppercase tracking-wider text-sky-400 leading-none">
                  AURON / {activeTab}
                </p>
                <h1 className="font-display text-sm font-bold tracking-tight truncate mt-0.5">{title}</h1>
              </div>
            </div>
            {notificationAndMenuButtons(true)}
          </header>

          {slideOverDrawer}
          {statusBanners}

          <main className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-3">{children}</main>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // LAYOUT 4: CREATIVE — Asymmetric header + Split dock + FAB
  // ═══════════════════════════════════════════════════════════
  if (layoutVariant === 'creative') {
    const leftTabs = PRIMARY_NAV_ITEMS.filter((t) => t.id === 'dashboard' || t.id === 'documents');
    const rightTabs = PRIMARY_NAV_ITEMS.filter((t) => t.id === 'workspace' || t.id === 'profile');

    return (
      <div
        data-layout-shell="creative"
        className="flex flex-col h-full omnidoc-canvas text-[var(--text-primary)] select-none overflow-x-hidden"
      >
        <header className="pt-safe px-4 pb-3 flex items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            {subView !== 'none' ? (
              <button
                type="button"
                onClick={onBack}
                className="min-w-[42px] min-h-[42px] rounded-2xl glass-card flex items-center justify-center text-[var(--text-primary)]"
                aria-label="Go back"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="p-2 rounded-2xl glass-liquid shrink-0">
                <OmniDocLogo size={26} />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-rose-400 leading-none">
                Creative Studio
              </p>
              <h1 className="font-display text-lg font-extrabold tracking-tight truncate mt-0.5">{title}</h1>
            </div>
          </div>
          {notificationAndMenuButtons(true)}
        </header>

        {slideOverDrawer}
        {statusBanners}

        <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 space-y-4">{children}</main>

        {/* Creative Quick Studio Launcher Sheet */}
        {creativeHubOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-end justify-center p-4 pb-24"
            role="presentation"
            onClick={() => setCreativeHubOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Quick Studio Launcher"
              className="w-full max-w-md glass-card p-4 space-y-3 border border-rose-400/35"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <p className="font-display text-sm font-bold">Launch a Studio</p>
                <button
                  type="button"
                  onClick={() => setCreativeHubOpen(false)}
                  aria-label="Close studio launcher"
                  className="min-w-[34px] min-h-[34px] rounded-full glass-pill flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {STUDIO_SHORTCUTS.map(({ id, shortLabel, icon: Icon, accent }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleDrawerSubView(id)}
                    className="min-h-[68px] p-2 rounded-2xl glass-crystal flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold active:scale-95 transition-transform"
                  >
                    <Icon className={`w-5 h-5 ${accent}`} />
                    <span>{shortLabel}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleDrawerTab('tools')}
                  className="min-h-[68px] p-2 rounded-2xl glass-crystal flex flex-col items-center justify-center gap-1.5 text-[11px] font-semibold active:scale-95 transition-transform"
                >
                  <Layers className="w-5 h-5 text-sky-400" />
                  <span>All Tools</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <nav
          aria-label="Primary navigation"
          className="creative-dock pb-safe px-2 pt-1.5 grid grid-cols-5 items-center gap-1 shrink-0 relative z-30"
        >
          {leftTabs.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id && subView === 'none';
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center py-1 rounded-2xl transition-all ${
                  active ? 'text-rose-400 font-bold' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[10px] mt-1 leading-none">{label}</span>
              </button>
            );
          })}

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setCreativeHubOpen((v) => !v)}
              aria-label="Open quick studio launcher"
              className={`creative-fab -mt-6 w-14 h-14 rounded-full text-white flex items-center justify-center border-2 border-white/40 transition-transform active:scale-95 ${
                creativeHubOpen ? 'rotate-45' : ''
              }`}
            >
              <Plus className="w-7 h-7" />
            </button>
          </div>

          {rightTabs.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id && subView === 'none';
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center py-1 rounded-2xl transition-all ${
                  active ? 'text-sky-400 font-bold' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[10px] mt-1 leading-none">{label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // LAYOUT 2 (DEFAULT): LIQUID GLASS — Floating pill dock
  // ═══════════════════════════════════════════════════════════
  return (
    <div
      data-layout-shell="liquid_glass"
      className="flex flex-col h-full omnidoc-canvas text-[var(--text-primary)] select-none overflow-x-hidden"
    >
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
        {notificationAndMenuButtons(false)}
      </header>

      {slideOverDrawer}
      {statusBanners}

      <main className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 space-y-4">{children}</main>

      <div className="px-3 pb-safe pt-1 shrink-0">
        <nav
          aria-label="Primary navigation"
          className="liquid-floating-dock rounded-2xl p-1.5 grid grid-cols-5 gap-1"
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
    </div>
  );
};
