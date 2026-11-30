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
import { useAuth } from '../context/AuthContext';
import { formatFileSize } from '../engines/formatDetector';
import { apiClient } from '../services/apiClient';
import { offlineStore } from '../services/offlineStore';
import { BackendDocument, MobileSubView, MobileTab, UserUsageMetrics, WorkspaceSummary } from '../types';

interface DashboardScreenProps {
    unreadCount?: number;
    onNavigateTab: (tab: MobileTab) => void;
    onOpenSubView: (view: MobileSubView) => void;
    onQuickCameraScan: () => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
    unreadCount = 0,
    onNavigateTab,
    onOpenSubView,
    onQuickCameraScan,
}) => {
    const { user, entitlements, uiConfig, isOnline } = useAuth();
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
            if (cachedD.length > 0) setRecentDocs(cachedD.slice(0, 4));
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
                    setRecentDocs(liveDocs.slice(0, 4));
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

    return (
        <div
            ref={containerRef}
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

            {/* Website-Matched Liquid Welcome Hero */}
            <section className="glass-liquid rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                            OmniDoc Mobile Workspace
                        </p>
                        <h2 className="font-display text-xl font-extrabold tracking-tight truncate mt-0.5">
                            Welcome back, {user?.fullName?.split(' ')[0] || 'Creator'}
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

            {/* System Announcement / Maintenance Banner */}
            {uiConfig?.maintenance_mode && (
                <div className="p-3.5 rounded-2xl bg-amber-950/75 border border-amber-500/45 text-amber-200 text-xs">
                    <strong>Maintenance Notice:</strong> {uiConfig.maintenance_message || 'Scheduled maintenance active.'}
                </div>
            )}
            {uiConfig?.announcement_banner && (
                <div className="p-3.5 rounded-2xl glass-card border-sky-400/35 text-xs">
                    {uiConfig.announcement_banner}
                </div>
            )}

            {/* Storage & Usage Card */}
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
                        <p className="font-display text-lg font-bold">{usage?.documents_count ?? recentDocs.length}</p>
                        <p className="text-[11px] text-[var(--text-secondary)]">Documents</p>
                    </div>
                    <div className="glass-crystal rounded-xl p-2.5">
                        <p className="font-display text-lg font-bold">{usage?.jobs_count ?? 0}</p>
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

            {/* Unread Notifications Strip */}
            <button
                type="button"
                onClick={() => onOpenSubView('notifications')}
                className="w-full min-h-[56px] glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left"
            >
                <div className="flex items-center gap-3 min-w-0">
                    <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${unreadCount > 0 ? 'bg-blue-500/20 text-sky-300' : 'glass-crystal text-[var(--text-secondary)]'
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

            {/* Available Studios & Tools Grid */}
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
                    <button
                        type="button"
                        onClick={() => onOpenSubView('pdf_studio')}
                        className="min-h-[64px] p-3.5 rounded-2xl glass-card flex items-center gap-3 text-left"
                    >
                        <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-400 shrink-0">
                            <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold">PDF Studio</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">Edit, sign, redact</p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => onOpenSubView('conversion_studio')}
                        className="min-h-[64px] p-3.5 rounded-2xl glass-card flex items-center gap-3 text-left"
                    >
                        <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-400 shrink-0">
                            <Repeat className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold">Convert</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">11 formats + ZIP</p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => onOpenSubView('word_studio')}
                        className="min-h-[64px] p-3.5 rounded-2xl glass-card flex items-center gap-3 text-left"
                    >
                        <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0">
                            <PenTool className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold">Word Studio</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">Rich DOCX editor</p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => onOpenSubView('sheets_studio')}
                        className="min-h-[64px] p-3.5 rounded-2xl glass-card flex items-center gap-3 text-left"
                    >
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
                            <FileSpreadsheet className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold">Excel Sheets</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">Formulas &amp; XLSX</p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => onOpenSubView('slides_studio')}
                        className="min-h-[64px] p-3.5 rounded-2xl glass-card flex items-center gap-3 text-left"
                    >
                        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
                            <Presentation className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold">PowerPoint</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">Decks &amp; present</p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => onOpenSubView('ocr_studio')}
                        className="min-h-[64px] p-3.5 rounded-2xl glass-card flex items-center gap-3 text-left"
                    >
                        <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center text-cyan-300 shrink-0">
                            <ScanText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold">OCR &amp; Image</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">Resize, OCR, scan</p>
                        </div>
                    </button>
                </div>
            </div>

            {/* Team Workspace Overview + AI Assistant */}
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
                            <p className="text-sm font-semibold">
                                Team Workspaces ({workspaces.length})
                            </p>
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
                            <p className="text-sm font-semibold">OmniCore AI &amp; Document Q&amp;A</p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">
                                Query indexed documents or run agent workflows
                            </p>
                        </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-sky-400 shrink-0" />
                </button>
            </div>

            {/* Recent Documents */}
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
                        {recentDocs.map((doc) => (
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
                                <span className="text-[10px] px-2 py-0.5 rounded-full glass-pill shrink-0">
                                    v{doc.version}
                                </span>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* Recent Processing Jobs */}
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
                                        className={`w-4 h-4 shrink-0 ${job.status === 'completed'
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
