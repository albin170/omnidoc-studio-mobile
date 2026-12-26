import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatFileSize } from '../engines/formatDetector';
import { DirectUpdateInfo } from '../services/appUpdateService';

export interface UpdateDownloadState {
  phase: 'idle' | 'downloading' | 'verifying' | 'ready_to_install' | 'needs_permission' | 'error';
  percent: number;
  bytesDownloaded: number;
  totalBytes: number;
  verifiedFilePath?: string | null;
  errorMessage?: string | null;
}

interface UpdateModalProps {
  open: boolean;
  updateInfo: DirectUpdateInfo | null;
  downloadState: UpdateDownloadState;
  onStartUpdate: () => void;
  onCancelDownload: () => void;
  onInstallReady: () => void;
  onOpenPermissionSettings: () => void;
  onDismissLater: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  updateInfo,
  downloadState,
  onStartUpdate,
  onCancelDownload,
  onInstallReady,
  onOpenPermissionSettings,
  onDismissLater,
}) => {
  if (!open || !updateInfo || !updateInfo.updateAvailable) return null;

  const isMandatory = Boolean(updateInfo.forceUpdate);
  const notesList = Array.isArray(updateInfo.releaseNotesList) && updateInfo.releaseNotesList.length > 0
    ? updateInfo.releaseNotesList
    : updateInfo.notes
    ? updateInfo.notes
        .split('\n')
        .map((l) => l.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean)
        .slice(0, 6)
    : ['Performance, security, and layout improvements.'];

  const channelLabel =
    updateInfo.deliveryMode === 'play_store'
      ? 'Google Play Update'
      : updateInfo.deliveryMode === 'signed_apk_install'
      ? 'Verified Direct APK'
      : updateInfo.deliveryMode === 'capacitor_ota_bundle'
      ? 'Over-The-Air Live Sync'
      : 'Live Cloud Update';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Update Available"
    >
      <div className="w-full max-w-md glass-card rounded-3xl p-5 space-y-4 border border-sky-400/35 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                isMandatory
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-sky-500/20 text-sky-300 border-sky-400/40'
              }`}
            >
              {isMandatory ? <AlertTriangle className="w-3 h-3" /> : <Download className="w-3 h-3" />}
              {isMandatory ? 'Mandatory Security Update' : channelLabel}
            </span>
            <h2 className="font-display text-lg font-extrabold tracking-tight">
              Update Available · v{updateInfo.latestVersion}
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Installed: v{updateInfo.currentVersion} (Build {updateInfo.currentVersionCode})
              {updateInfo.latestVersionCode ? ` → New: Build ${updateInfo.latestVersionCode}` : ''}
            </p>
          </div>
          {!isMandatory && downloadState.phase !== 'downloading' && (
            <button
              type="button"
              onClick={onDismissLater}
              aria-label="Close update dialog"
              className="min-w-[36px] min-h-[36px] rounded-xl glass-pill flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Release Notes */}
        <div className="glass-crystal rounded-2xl p-3.5 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            What&apos;s New
          </p>
          <ul className="space-y-1 text-xs text-[var(--text-primary)] list-disc list-inside">
            {notesList.map((note, idx) => (
              <li key={idx} className="leading-snug">
                {note}
              </li>
            ))}
          </ul>
        </div>

        {/* Metadata & Integrity */}
        {(updateInfo.apkSizeBytes || updateInfo.apkSha256) && (
          <div className="glass-crystal rounded-2xl p-3 space-y-1.5 text-[11px]">
            {updateInfo.apkSizeBytes ? (
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Download Size</span>
                <span className="font-mono-code font-semibold">{formatFileSize(updateInfo.apkSizeBytes)}</span>
              </div>
            ) : null}
            {updateInfo.apkSha256 && (
              <div className="space-y-0.5">
                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> SHA-256 Verified Before Install
                </span>
                <p className="font-mono-code text-[10px] text-[var(--text-muted)] break-all">
                  {updateInfo.apkSha256}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Mandatory Notice */}
        {isMandatory && (
          <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 leading-snug">
            This release contains required security/compatibility updates. Your local documents remain untouched and safe during installation.
          </div>
        )}

        {/* Live Progress */}
        {(downloadState.phase === 'downloading' || downloadState.phase === 'verifying') && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-sky-300 flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                {downloadState.phase === 'verifying'
                  ? 'Verifying SHA-256 & signing key...'
                  : `Downloading update (${downloadState.percent}%)`}
              </span>
              {downloadState.totalBytes > 0 && (
                <span className="font-mono-code text-[10px] text-[var(--text-secondary)]">
                  {formatFileSize(downloadState.bytesDownloaded)} / {formatFileSize(downloadState.totalBytes)}
                </span>
              )}
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#38BDF8] transition-all"
                style={{ width: `${Math.min(100, Math.max(4, downloadState.percent))}%` }}
              />
            </div>
          </div>
        )}

        {downloadState.phase === 'ready_to_install' && (
          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>
              SHA-256 checksum &amp; signing certificate verified. Tap <strong>Install Now</strong> and confirm Android&apos;s package installer prompt.
            </span>
          </div>
        )}

        {downloadState.phase === 'needs_permission' && (
          <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-xs text-amber-200 leading-snug">
            To install verified direct APK updates, enable <strong>Install unknown apps</strong> for OmniDoc Studio in Android Settings, then return and tap Install Now.
          </div>
        )}

        {downloadState.phase === 'error' && downloadState.errorMessage && (
          <div role="alert" className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
            {downloadState.errorMessage}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2 pt-1">
          {downloadState.phase === 'downloading' ? (
            <button
              type="button"
              onClick={onCancelDownload}
              className="flex-1 min-h-[46px] rounded-xl glass-btn-secondary text-xs font-semibold"
            >
              Cancel Download
            </button>
          ) : downloadState.phase === 'needs_permission' ? (
            <>
              <button
                type="button"
                onClick={onOpenPermissionSettings}
                className="flex-1 min-h-[46px] rounded-xl glass-btn-primary text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" /> Open Settings
              </button>
              <button
                type="button"
                onClick={onInstallReady}
                className="min-h-[46px] px-4 rounded-xl glass-btn-secondary text-xs font-semibold"
              >
                Retry Install
              </button>
            </>
          ) : downloadState.phase === 'ready_to_install' ? (
            <button
              type="button"
              onClick={onInstallReady}
              className="flex-1 min-h-[46px] rounded-xl glass-btn-primary text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Install Now
            </button>
          ) : (
            <button
              type="button"
              disabled={downloadState.phase === 'verifying'}
              onClick={onStartUpdate}
              className="flex-1 min-h-[46px] rounded-xl glass-btn-primary text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>
                {downloadState.phase === 'error'
                  ? 'Retry Update'
                  : updateInfo.deliveryMode === 'play_store'
                  ? 'Update via Google Play'
                  : 'Update Now'}
              </span>
            </button>
          )}

          {!isMandatory && downloadState.phase !== 'downloading' && (
            <button
              type="button"
              onClick={onDismissLater}
              className="min-h-[46px] px-4 rounded-xl glass-btn-secondary text-xs font-semibold"
            >
              Later
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
