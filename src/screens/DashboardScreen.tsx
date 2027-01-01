import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  Layers,
  PenTool,
  Presentation,
  RefreshCw,
  Repeat,
  ScanText,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { AuronIntroSection } from '../components/AuronBrand';
import { useAuth } from '../context/AuthContext';
import { formatFileSize } from '../engines/formatDetector';
import { apiClient } from '../services/apiClient';
import { offlineStore } from '../services/offlineStore';
import { MobileLayoutVariant, useLayoutVariant } from '../theme/designTokens';
import { BackendDocument, MobileSubView, MobileTab, UserUsageMetrics, WorkspaceSummary } from '../types';

interface DashboardScreenProps {
  unreadCount?: number;
  layoutVariant?: MobileLayoutVariant;
  onNavigateTab: (tab: MobileTab) => void;
  onOpenSubView: (view: MobileSubView) => void;
  onQuickCameraScan: () => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  unreadCount = 0,
  layoutVariant: propLayoutVariant,
  onNavigateTab,
  onOpenSubView,
  onQuickCameraScan,
}) => {
  const { user, entitlements, uiConfig, isOnline } = useAuth();
  const storedLayout = useLayoutVariant();
  const layoutVariant = propLayoutVariant ?? storedLayout;

  const [usage, setUsage] = useState<UserUsageMetrics | null>(null);
  const [recentDocs, setRecentDocs] = useState<BackendDocument[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pullOffset, setPullOffset] = useState(0);

  const touchStartYRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadDashboard = useCallback(async () => {
    setRefreshing(true);
    try {
      const [cachedU, cachedD, syncTs] = await Promise.all([
        offlineStore.getCachedUsage(),
        offlineStore.getCachedDocuments(),
        offlineStore.getLastSyncTimestamp(),
      ]);
      if (cachedU) setUsage(cachedU);
      if (cachedD.length > 0) setRecentDocs(cachedD.slice(0, 6));
      setLastSync(syncTs);

      if (isOnline) {
        const [liveUsage, liveDocs, liveWorkspaces] = await Promise.all([
          apiClient.getUsage().catch(() => null),
          apiClient.listDocuments().catch(() => null),
          apiClient.listWorkspaces().catch(() => null),
        ]);
        if (liveUsage) {
          setUsage(liveUsage);
          await offlineStore.cacheUsage(liveUsage);
        }
        if (liveDocs) {
          setRecentDocs(liveDocs.slice(0, 6));
          await offlineStore.cacheDocuments(liveDocs);
          setLastSync(Date.now());
        }
        if (liveWorkspaces) {
          setWorkspaces(liveWorkspaces);
        }
      }
    } finally {
      setRefreshing(false);
    }
  }, [isOnline]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const scrollParent = containerRef.current?.closest('main');
    if (scrollParent && scrollParent.scrollTop > 4) {
      touchStartYRef.current = null;
      return;
    }
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || refreshing) return;
    const currentY = e.touches[0]?.clientY ?? touchStartYRef.current;
    const delta = currentY - touchStartYRef.current;
    if (delta > 0) {
      setPullOffset(Math.min(64, Math.round(delta * 0.45)));
    }
  };

  const handleTouchEnd = () => {
    if (pullOffset >= 44 && !refreshing) {
      void loadDashboard();
    }
    touchStartYRef.current = null;
    setPullOffset(0);
  };

  const usedBytes = usage?.storage_used_bytes ?? 0;
  const quotaBytes = usage?.storage_quota_bytes ?? entitlements?.storage_quota_bytes ?? 1024 * 1024 * 1024;
  const quotaPct = Math.min(100, Math.round((usedBytes / Math.max(1, quotaBytes)) * 100));
  const recentJobs = usage?.recent_jobs ?? [];
  const docCount = usage?.documents_count ?? recentDocs.length;
  const jobCount = usage?.jobs_count ?? 0;
  const firstName = user?.fullName?.split(' ')[0] || 'Creator';

  const maintenanceAndAnnouncement = (
    <>
      {uiConfig?.maintenance_mode && (
        <div className="p-3 rounded-xl bg-amber-950/75 border border-amber-500/45 text-amber-200 text-xs">
          <strong>Maintenance Notice:</strong> {uiConfig.maintenance_message || 'Scheduled maintenance active.'}
        </div>
      )}
      {uiConfig?.announcement_banner && (
        <div className="p-3 rounded-xl glass-card border-sky-400/35 text-xs">{uiConfig.announcement_banner}</div>
      )}
    </>
  );

  // ═══════════════════════════════════════════════════════════
  // LAYOUT 1: MINIMAL — Airy single-column list & text actions
  // ═══════════════════════════════════════════════════════════
  if (layoutVariant === 'minimal') {
    return (
      <div
        ref={containerRef}
        data-dashboard-layout="minimal"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="space-y-6 pb-8"
      >
        {maintenanceAndAnnouncement}

        <section className="space-y-3 border-b border-white/10 pb-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-[var(--text-muted)]">Overview</p>
              <h2 className="font-display text-2xl font-semibold tracking-tight truncate mt-0.5">
                Hello, {firstName}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={refreshing}
              className="min-w-[38px] min-h-[38px] rounded-lg border border-white/10 flex items-center justify-center disabled:opacity-50"
              aria-label="Refresh dashboard"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>
                {formatFileSize(usedBytes)} of {formatFileSize(quotaBytes)}
              </span>
              <span>
                {docCount} files · {quotaPct}%
              </span>
            </div>
            <div className="h-1 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-[var(--text-primary)] rounded-full transition-all" style={{ width: `${quotaPct}%` }} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigateTab('documents')}
              className="min-h-[40px] px-4 rounded-lg glass-btn-primary text-xs font-semibold flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" /> Upload
            </button>
            <button
              type="button"
              onClick={onQuickCameraScan}
              className="min-h-[40px] px-4 rounded-lg border border-white/15 text-xs font-medium flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" /> Scan PDF
            </button>
            <button
              type="button"
              onClick={() => onOpenSubView('pdf_studio')}
              className="min-h-[40px] px-4 rounded-lg border border-white/15 text-xs font-medium"
            >
              PDF Studio
            </button>
            <button
              type="button"
              onClick={() => onOpenSubView('ai_assistant')}
              className="min-h-[40px] px-4 rounded-lg border border-white/15 text-xs font-medium"
            >
              AI Q&amp;A
            </button>
          </div>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[var(--text-secondary)]">Recent Files</h3>
            <button type="button" onClick={() => onNavigateTab('documents')} className="text-xs underline underline-offset-4">
              All documents
            </button>
          </div>
          {recentDocs.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4">No documents yet. Upload a file or scan with camera.</p>
          ) : (
            <div className="divide-y divide-white/10 border-t border-b border-white/10">
              {recentDocs.slice(0, 5).map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onNavigateTab('documents')}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{doc.filename}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {doc.format_type.toUpperCase()} · {formatFileSize(doc.file_size)}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-[var(--text-secondary)]">Quick Access</h3>
          <div className="divide-y divide-white/10 border-t border-b border-white/10 text-xs">
            {[
              { label: 'Word Studio', action: () => onOpenSubView('word_studio') },
              { label: 'PowerPoint Slides', action: () => onOpenSubView('slides_studio') },
              { label: 'Excel Sheets', action: () => onOpenSubView('sheets_studio') },
              { label: 'Batch Conversion', action: () => onOpenSubView('conversion_studio') },
              { label: 'OCR & Image Studio', action: () => onOpenSubView('ocr_studio') },
              { label: `Notifications (${unreadCount} unread)`, action: () => onOpenSubView('notifications') },
            ].map((row) => (
              <button
                key={row.label}
                type="button"
                onClick={row.action}
                className="w-full py-3 flex items-center justify-between text-left"
              >
                <span className="font-medium">{row.label}</span>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // LAYOUT 3: PROFESSIONAL — Dense KPI strip + tabular view
  // ═══════════════════════════════════════════════════════════
  if (layoutVariant === 'professional') {
    return (
      <div
        ref={containerRef}
        data-dashboard-layout="professional"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="space-y-3 pb-6"
      >
        {maintenanceAndAnnouncement}

        {/* Structured KPI Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="glass-card p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Storage</p>
            <p className="font-mono-code text-sm font-bold mt-0.5">{quotaPct}%</p>
            <p className="text-[10px] text-[var(--text-secondary)] truncate">{formatFileSize(usedBytes)}</p>
          </div>
          <div className="glass-card p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Documents</p>
            <p className="font-mono-code text-sm font-bold mt-0.5">{docCount}</p>
            <p className="text-[10px] text-[var(--text-secondary)] truncate">Shared vault</p>
          </div>
          <div className="glass-card p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Jobs</p>
            <p className="font-mono-code text-sm font-bold mt-0.5">{jobCount}</p>
            <p className="text-[10px] text-[var(--text-secondary)] truncate">{workspaces.length} spaces</p>
          </div>
        </div>

        {/* Dense Action Toolbar */}
        <div className="glass-card p-2 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onNavigateTab('documents')}
              className="h-9 px-3 rounded-lg glass-btn-primary text-[11px] font-semibold flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" /> Upload
            </button>
            <button
              type="button"
              onClick={onQuickCameraScan}
              className="h-9 px-3 rounded-lg glass-pill text-[11px] font-semibold flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" /> Scan
            </button>
            <button
              type="button"
              onClick={() => onOpenSubView('conversion_studio')}
              className="h-9 px-3 rounded-lg glass-pill text-[11px] font-semibold flex items-center gap-1.5"
            >
              <Repeat className="w-3.5 h-3.5" /> Convert
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={refreshing}
            className="h-9 w-9 rounded-lg glass-pill flex items-center justify-center"
            aria-label="Refresh dashboard"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Compact Studio Launcher Bar */}
        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
          {[
            { label: 'PDF', icon: FileText, color: 'text-rose-400', view: 'pdf_studio' as MobileSubView },
            { label: 'Word', icon: PenTool, color: 'text-sky-400', view: 'word_studio' as MobileSubView },
            { label: 'Slides', icon: Presentation, color: 'text-amber-400', view: 'slides_studio' as MobileSubView },
            { label: 'Sheets', icon: FileSpreadsheet, color: 'text-emerald-400', view: 'sheets_studio' as MobileSubView },
            { label: 'OCR', icon: ScanText, color: 'text-cyan-400', view: 'ocr_studio' as MobileSubView },
            { label: 'AI', icon: Sparkles, color: 'text-blue-400', view: 'ai_assistant' as MobileSubView },
          ].map(({ label, icon: Icon, color, view }) => (
            <button
              key={label}
              type="button"
              onClick={() => onOpenSubView(view)}
              className="glass-card py-2 px-2.5 flex items-center gap-2 text-left hover:border-blue-500/40"
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${color}`} />
              <span className="font-semibold truncate">{label}</span>
            </button>
          ))}
        </div>

        {/* Tabular Document Ledger */}
        <div className="glass-card overflow-hidden">
          <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <span>Document Vault</span>
            <button type="button" onClick={() => onNavigateTab('documents')} className="text-blue-400 normal-case">
              Open Manager
            </button>
          </div>
          {recentDocs.length === 0 ? (
            <p className="p-3 text-xs text-[var(--text-muted)]">No documents synced.</p>
          ) : (
            <div className="divide-y divide-white/10">
              {recentDocs.slice(0, 6).map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onNavigateTab('documents')}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs hover:bg-white/5"
                >
                  <span className="font-medium truncate flex-1">{doc.filename}</span>
                  <span className="font-mono-code text-[10px] text-[var(--text-muted)] uppercase w-11 text-right">
                    {doc.format_type}
                  </span>
                  <span className="font-mono-code text-[10px] text-[var(--text-secondary)] w-16 text-right">
                    {formatFileSize(doc.file_size)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Jobs Table */}
        <div className="glass-card overflow-hidden">
          <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <span>Recent Jobs</span>
            <button type="button" onClick={() => onOpenSubView('history')} className="text-blue-400 normal-case">
              History
            </button>
          </div>
          {recentJobs.length === 0 ? (
            <p className="p-3 text-xs text-[var(--text-muted)]">No processing jobs recorded.</p>
          ) : (
            <div className="divide-y divide-white/10">
              {recentJobs.slice(0, 4).map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => onOpenSubView('history')}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs"
                >
                  <span className="truncate font-medium flex-1">{job.title || job.type}</span>
                  <span className="font-mono-code text-[10px] uppercase text-sky-400">{job.status}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // LAYOUT 4: CREATIVE — Asymmetric Bento Mosaic
  // ═══════════════════════════════════════════════════════════
  if (layoutVariant === 'creative') {
    return (
      <div
        ref={containerRef}
        data-dashboard-layout="creative"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="space-y-4 pb-8"
      >
        {maintenanceAndAnnouncement}

        {/* Asymmetric Bento Hero Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onOpenSubView('pdf_studio')}
            className="row-span-2 p-4 rounded-[26px] text-left flex flex-col justify-between min-h-[176px] border border-rose-400/35 bg-gradient-to-br from-rose-500/30 via-fuchsia-950/50 to-slate-950/80 active:scale-[0.98] transition-transform"
          >
            <div className="w-11 h-11 rounded-2xl bg-rose-500/25 flex items-center justify-center text-rose-300">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-rose-300">Featured</span>
              <p className="font-display text-lg font-extrabold leading-tight">PDF Studio</p>
              <p className="text-[11px] text-white/75 leading-snug">Edit, redact, watermark &amp; lock</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onQuickCameraScan}
            className="p-3.5 rounded-[22px] text-left glass-card border border-amber-400/30 bg-gradient-to-br from-amber-500/20 to-transparent flex flex-col justify-between min-h-[82px]"
          >
            <Camera className="w-5 h-5 text-amber-300" />
            <p className="font-display text-sm font-bold mt-2">Scan to PDF</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('documents')}
            className="p-3.5 rounded-[22px] text-left glass-card border border-sky-400/30 bg-gradient-to-br from-sky-500/20 to-transparent flex flex-col justify-between min-h-[82px]"
          >
            <div className="flex items-center justify-between">
              <Upload className="w-5 h-5 text-sky-300" />
              <span className="font-mono-code text-[11px] font-bold text-sky-300">{docCount}</span>
            </div>
            <p className="font-display text-sm font-bold mt-2">Upload Vault</p>
          </button>
        </div>

        {/* Expressive Studio Ribbon */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {[
            { label: 'Word', sub: 'DOCX', icon: PenTool, color: 'text-sky-300', view: 'word_studio' as MobileSubView },
            { label: 'Slides', sub: 'PPTX', icon: Presentation, color: 'text-amber-300', view: 'slides_studio' as MobileSubView },
            { label: 'Sheets', sub: 'XLSX', icon: FileSpreadsheet, color: 'text-emerald-300', view: 'sheets_studio' as MobileSubView },
            { label: 'Convert', sub: '11 formats', icon: Repeat, color: 'text-rose-300', view: 'conversion_studio' as MobileSubView },
            { label: 'OCR', sub: 'Images', icon: ScanText, color: 'text-cyan-300', view: 'ocr_studio' as MobileSubView },
          ].map(({ label, sub, icon: Icon, color, view }) => (
            <button
              key={label}
              type="button"
              onClick={() => onOpenSubView(view)}
              className="shrink-0 w-24 p-3 rounded-2xl glass-card flex flex-col items-start gap-2 text-left"
            >
              <Icon className={`w-5 h-5 ${color}`} />
              <div>
                <p className="font-display text-xs font-bold">{label}</p>
                <p className="text-[10px] text-[var(--text-muted)]">{sub}</p>
              </div>
            </button>
          ))}
        </div>

        {/* Storage & AI Pill */}
        <div className="grid grid-cols-5 gap-2">
          <div className="col-span-3 glass-card p-3.5 space-y-2">
            <p className="text-[10px] uppercase font-bold text-sky-300">Vault Meter</p>
            <p className="font-display text-xl font-extrabold">{quotaPct}%</p>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-sky-400"
                style={{ width: `${quotaPct}%` }}
              />
            </div>
            <p className="text-[10px] text-[var(--text-secondary)] truncate">{formatFileSize(usedBytes)} used</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenSubView('ai_assistant')}
            className="col-span-2 p-3.5 rounded-[24px] glass-liquid border border-sky-400/35 flex flex-col justify-between text-left"
          >
            <Sparkles className="w-6 h-6 text-sky-300" />
            <p className="font-display text-xs font-extrabold leading-tight">Ask AURON Intelligence</p>
          </button>
        </div>

        {/* Recent Files */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-rose-300">Latest Drops</h3>
            <button type="button" onClick={() => onNavigateTab('documents')} className="text-xs text-sky-400 font-semibold">
              See all
            </button>
          </div>
          {recentDocs.length === 0 ? (
            <div className="glass-card p-5 text-center text-xs text-[var(--text-secondary)]">
              No files yet — tap + below to create or scan.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {recentDocs.slice(0, 4).map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onNavigateTab('documents')}
                  className="glass-card p-3 flex items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500/20 to-sky-500/20 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-sky-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{doc.filename}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {doc.format_type.toUpperCase()} · {formatFileSize(doc.file_size)}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════
  // LAYOUT 2 (DEFAULT): LIQUID GLASS
  // ═══════════════════════════════════════════════════════════
  return (
    <div
      ref={containerRef}
      data-dashboard-layout="liquid_glass"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="space-y-4 pb-6"
    >
      {pullOffset > 8 && (
        <div
          className="flex items-center justify-center gap-2 text-[11px] text-sky-300 transition-all"
          style={{ height: `${Math.min(36, pullOffset)}px` }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${pullOffset >= 44 ? 'animate-spin' : ''}`} />
          <span>{pullOffset >= 44 ? 'Release to sync...' : 'Pull down to refresh'}</span>
        </div>
      )}

      <section className="glass-liquid rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              AURON · Intelligent Document Technology
            </p>
            <h2 className="font-display text-xl font-extrabold tracking-tight truncate mt-0.5">
              Welcome back, {firstName}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{user?.email}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase glass-pill-active">
              {entitlements?.plan_name || user?.planTier || 'Free'}
            </span>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={refreshing}
              className="min-w-[44px] min-h-[44px] rounded-xl glass-pill flex items-center justify-center disabled:opacity-60"
              aria-label="Refresh dashboard"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('documents')}
            className="min-h-[44px] rounded-xl glass-btn-primary text-xs flex items-center justify-center gap-2 px-3"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Document</span>
          </button>
          <button
            type="button"
            onClick={onQuickCameraScan}
            className="min-h-[44px] rounded-xl glass-btn-secondary text-xs flex items-center justify-center gap-2 px-3"
          >
            <Camera className="w-4 h-4 text-sky-400" />
            <span>Scan to PDF</span>
          </button>
        </div>
      </section>

      {maintenanceAndAnnouncement}

      <AuronIntroSection variant="compact" />

      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-sky-400" />
            Shared Vault Storage ({quotaPct}%)
          </span>
          <span className="font-semibold">
            {formatFileSize(usedBytes)} / {formatFileSize(quotaBytes)}
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-950/80 border border-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#FF3366] via-[#3B82F6] to-[#38BDF8] transition-all"
            style={{ width: `${quotaPct}%` }}
          />
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <div className="glass-crystal rounded-xl p-2.5">
            <p className="font-display text-lg font-bold">{docCount}</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Documents</p>
          </div>
          <div className="glass-crystal rounded-xl p-2.5">
            <p className="font-display text-lg font-bold">{jobCount}</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Jobs</p>
          </div>
          <div className="glass-crystal rounded-xl p-2.5">
            <p className="text-sm font-bold text-emerald-400 flex items-center justify-center gap-1 pt-0.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="truncate">{user?.role?.toUpperCase()}</span>
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">Role</p>
          </div>
        </div>
        {lastSync && (
          <p className="text-[10px] text-[var(--text-muted)] text-right">
            Last synced: {new Date(lastSync).toLocaleTimeString()}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => onOpenSubView('notifications')}
        className="w-full min-h-[56px] glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              unreadCount > 0 ? 'bg-blue-500/20 text-sky-300' : 'glass-crystal text-[var(--text-secondary)]'
            }`}
          >
            <Bell className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {unreadCount > 0
                ? `${unreadCount} Unread Notification${unreadCount === 1 ? '' : 's'}`
                : 'Notifications & Alerts'}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {unreadCount > 0
                ? 'Tap to review workflow and account alerts'
                : 'All caught up · Tap to open notifications center'}
            </p>
          </div>
        </div>
        {unreadCount > 0 && (
          <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-bold shrink-0">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Document Studios &amp; Tools
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab('tools')}
            className="text-xs text-sky-400 font-semibold flex items-center gap-1 min-h-[36px]"
          >
            <Layers className="w-3.5 h-3.5" /> Open Tools
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { title: 'PDF Studio', sub: 'Edit, sign, redact', icon: FileText, box: 'bg-rose-500/15 border-rose-500/25 text-rose-400', view: 'pdf_studio' as MobileSubView },
            { title: 'Convert', sub: '11 formats + ZIP', icon: Repeat, box: 'bg-sky-500/15 border-sky-500/25 text-sky-400', view: 'conversion_studio' as MobileSubView },
            { title: 'Word Studio', sub: 'Rich DOCX editor', icon: PenTool, box: 'bg-blue-500/15 border-blue-500/25 text-blue-400', view: 'word_studio' as MobileSubView },
            { title: 'Excel Sheets', sub: 'Formulas & XLSX', icon: FileSpreadsheet, box: 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400', view: 'sheets_studio' as MobileSubView },
            { title: 'PowerPoint', sub: 'Decks & templates', icon: Presentation, box: 'bg-amber-500/15 border-amber-500/25 text-amber-400', view: 'slides_studio' as MobileSubView },
            { title: 'OCR & Image', sub: 'Resize, OCR, scan', icon: ScanText, box: 'bg-cyan-500/15 border-cyan-500/25 text-cyan-300', view: 'ocr_studio' as MobileSubView },
          ].map(({ title, sub, icon: Icon, box, view }) => (
            <button
              key={title}
              type="button"
              onClick={() => onOpenSubView(view)}
              className="min-h-[64px] p-3.5 rounded-2xl glass-card flex items-center gap-3 text-left"
            >
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${box}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">{sub}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigateTab('workspace')}
          className="w-full min-h-[60px] p-3.5 rounded-2xl glass-card flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-300 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Team Workspaces ({workspaces.length})</p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {workspaces.length > 0
                  ? `Active: ${workspaces[0].name} · ${workspaces[0].member_count} members`
                  : 'Collaborate on shared files, invitations & workspace chat'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onOpenSubView('ai_assistant')}
          className="w-full min-h-[60px] p-3.5 rounded-2xl glass-liquid flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">AURON Intelligence &amp; Document Q&amp;A</p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                Query indexed documents or run agent workflows
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-sky-400 shrink-0" />
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Recent Documents
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab('documents')}
            className="text-xs text-sky-400 font-semibold flex items-center gap-1 min-h-[36px]"
          >
            <FolderOpen className="w-3.5 h-3.5" /> View All Docs
          </button>
        </div>

        {refreshing && recentDocs.length === 0 ? (
          <div className="space-y-2">
            {[1, 2].map((n) => (
              <div key={n} className="h-14 rounded-xl skeleton-shimmer border border-white/10" />
            ))}
          </div>
        ) : recentDocs.length === 0 ? (
          <div className="glass-card rounded-2xl p-5 text-center text-xs text-[var(--text-secondary)]">
            <FolderOpen className="w-7 h-7 mx-auto mb-2 opacity-60" />
            No documents synced yet. Upload a document in Documents or scan with your camera.
          </div>
        ) : (
          <div className="space-y-2">
            {recentDocs.slice(0, 4).map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => onNavigateTab('documents')}
                className="w-full min-h-[54px] glass-card rounded-xl p-3 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-blue-500/15 text-sky-300 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{doc.filename}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {doc.format_type.toUpperCase()} · {formatFileSize(doc.file_size)}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full glass-pill shrink-0">v{doc.version}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Recent Activity &amp; Jobs
          </h3>
          <button
            type="button"
            onClick={() => onOpenSubView('history')}
            className="text-xs text-sky-400 font-semibold min-h-[36px]"
          >
            View History
          </button>
        </div>

        {recentJobs.length === 0 ? (
          <div className="glass-card rounded-2xl p-4 text-center text-xs text-[var(--text-secondary)]">
            <Clock className="w-6 h-6 mx-auto mb-1.5 opacity-60" />
            No recent cloud processing jobs recorded.
          </div>
        ) : (
          <div className="space-y-2">
            {recentJobs.slice(0, 4).map((job) => (
              <button
                key={job.id}
                type="button"
                onClick={() => onOpenSubView('history')}
                className="w-full min-h-[52px] glass-card rounded-xl p-3 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      job.status === 'completed'
                        ? 'text-emerald-400'
                        : job.status === 'failed' || job.status === 'cancelled'
                        ? 'text-rose-400'
                        : 'text-sky-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{job.title || job.type}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {job.mode} · {new Date(job.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] uppercase px-2 py-0.5 rounded-full glass-pill shrink-0">
                  {job.status}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
