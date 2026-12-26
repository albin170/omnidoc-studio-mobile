import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Package,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';

interface MobileReleaseRecord {
  id: string;
  app_id: string;
  version_name: string;
  version_code: number;
  minimum_version_code: number;
  force_update: boolean;
  channel: string;
  track: string;
  release_status: string;
  rollout_percentage: number;
  release_notes: string[];
  play_store_url: string | null;
  direct_apk_url: string | null;
  apk_filename: string | null;
  apk_size_bytes: number | null;
  apk_sha256: string | null;
  has_private_apk: boolean;
  aab_filename: string | null;
  aab_size_bytes: number | null;
  aab_sha256: string | null;
  has_private_aab: boolean;
  signing_cert_sha256: string | null;
  published_at: string | null;
  created_at: string;
}

interface MobileReleaseEventRecord {
  id: string;
  release_id: string | null;
  event_type: string;
  channel: string;
  from_version_code: number | null;
  to_version_code: number | null;
  device_info: string | null;
  error_message: string | null;
  created_at: string;
}

export const MobileReleaseManagerSection: React.FC<{
  onToast: (type: 'info' | 'success' | 'error', message: string) => void;
}> = ({ onToast }) => {
  const [releases, setReleases] = useState<MobileReleaseRecord[]>([]);
  const [events, setEvents] = useState<MobileReleaseEventRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [versionName, setVersionName] = useState('');
  const [versionCode, setVersionCode] = useState('');
  const [minVersionCode, setMinVersionCode] = useState('1');
  const [channel, setChannel] = useState<'both' | 'direct_apk' | 'play_store'>('both');
  const [track, setTrack] = useState<'production' | 'beta' | 'internal'>('production');
  const [rolloutPct, setRolloutPct] = useState('100');
  const [forceUpdate, setForceUpdate] = useState(false);
  const [playStoreUrl, setPlayStoreUrl] = useState('');
  const [directApkUrl, setDirectApkUrl] = useState('');
  const [apkSha256, setApkSha256] = useState('');
  const [notesText, setNotesText] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [relList, evList] = await Promise.all([
        apiClient.listAdminMobileReleases(),
        apiClient.listAdminMobileReleaseEvents(30).catch(() => []),
      ]);
      setReleases(relList as MobileReleaseRecord[]);
      setEvents(evList as MobileReleaseEventRecord[]);
    } catch (err: any) {
      onToast('error', err?.message || 'Unable to load Mobile Release Manager');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!versionName.trim() || !versionCode.trim()) return;
    setBusyId('create');
    try {
      const created = await apiClient.createAdminMobileRelease({
        app_id: 'studio.omnidoc.mobile',
        version_name: versionName.trim(),
        version_code: Number(versionCode),
        minimum_version_code: Number(minVersionCode) || 1,
        force_update: forceUpdate,
        channel,
        track,
        rollout_percentage: Math.min(100, Math.max(1, Number(rolloutPct) || 100)),
        release_notes: notesText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        play_store_url: playStoreUrl.trim() || null,
        direct_apk_url: directApkUrl.trim() || null,
        apk_sha256: apkSha256.trim() || null,
      });
      onToast('success', `Created draft release v${created.version_name} (Code ${created.version_code})`);
      setVersionName('');
      setVersionCode('');
      setPlayStoreUrl('');
      setDirectApkUrl('');
      setApkSha256('');
      setNotesText('');
      setForceUpdate(false);
      await loadAll();
    } catch (err: any) {
      onToast('error', err?.message || 'Release creation failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpload = async (releaseId: string, artifact: 'apk' | 'aab', file: File) => {
    setBusyId(`${releaseId}-${artifact}`);
    try {
      await apiClient.uploadAdminMobileReleaseArtifact(releaseId, artifact, file);
      onToast('success', `Uploaded ${artifact.toUpperCase()} (${file.name}) with server SHA-256 verification.`);
      await loadAll();
    } catch (err: any) {
      onToast('error', err?.message || `${artifact.toUpperCase()} upload failed`);
    } finally {
      setBusyId(null);
    }
  };

  const handleAction = async (releaseId: string, action: 'publish' | 'unpublish' | 'disable') => {
    setBusyId(`${releaseId}-${action}`);
    try {
      const updated = await apiClient.updateAdminMobileReleaseStatus(releaseId, action);
      onToast('success', `Release v${updated.version_name} status: ${updated.release_status}`);
      await loadAll();
    } catch (err: any) {
      onToast('error', err?.message || `Action ${action} failed`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-1.5 text-sky-300">
            <Smartphone className="w-4 h-4" /> Mobile Release Manager
          </h3>
          <p className="text-[10px] text-slate-400">
            Signing keys remain strictly in CI/server custody and never touch client apps.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          aria-label="Refresh mobile releases"
          className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-200"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <form onSubmit={handleCreate} className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2.5 text-xs">
        <p className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
          <Plus className="w-3.5 h-3.5 text-emerald-400" /> Create Draft Release
        </p>

        <div className="grid grid-cols-2 gap-2">
          <input
            required
            type="text"
            aria-label="Version name"
            value={versionName}
            onChange={(e) => setVersionName(e.target.value)}
            placeholder="Version (e.g. 2.4.0)"
            className="h-9 px-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
          />
          <input
            required
            type="number"
            min={1}
            aria-label="Version code"
            value={versionCode}
            onChange={(e) => setVersionCode(e.target.value)}
            placeholder="Code (e.g. 7)"
            className="h-9 px-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
          />
          <input
            type="number"
            min={1}
            aria-label="Minimum version code"
            value={minVersionCode}
            onChange={(e) => setMinVersionCode(e.target.value)}
            placeholder="Min code"
            className="h-9 px-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
          />
          <input
            type="number"
            min={1}
            max={100}
            aria-label="Rollout percentage"
            value={rolloutPct}
            onChange={(e) => setRolloutPct(e.target.value)}
            placeholder="Rollout %"
            className="h-9 px-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Distribution channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value as 'both' | 'direct_apk' | 'play_store')}
            className="h-9 px-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
          >
            <option value="both">Both Channels</option>
            <option value="direct_apk">Direct APK</option>
            <option value="play_store">Play Store</option>
          </select>
          <select
            aria-label="Release track"
            value={track}
            onChange={(e) => setTrack(e.target.value as 'production' | 'beta' | 'internal')}
            className="h-9 px-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
          >
            <option value="production">Production</option>
            <option value="beta">Beta</option>
            <option value="internal">Internal</option>
          </select>
        </div>

        <label className="flex items-center justify-between text-slate-200 px-1 py-0.5 cursor-pointer">
          <span>Mandatory security update</span>
          <input
            type="checkbox"
            checked={forceUpdate}
            onChange={(e) => setForceUpdate(e.target.checked)}
          />
        </label>

        <input
          type="url"
          aria-label="Play Store URL"
          value={playStoreUrl}
          onChange={(e) => setPlayStoreUrl(e.target.value)}
          placeholder="Play Store HTTPS URL (optional)"
          className="w-full h-9 px-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
        />
        <input
          type="url"
          aria-label="Direct APK URL"
          value={directApkUrl}
          onChange={(e) => setDirectApkUrl(e.target.value)}
          placeholder="External Direct APK HTTPS URL (optional)"
          className="w-full h-9 px-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
        />
        <input
          type="text"
          aria-label="APK SHA-256"
          value={apkSha256}
          onChange={(e) => setApkSha256(e.target.value)}
          placeholder="APK SHA-256 (auto-computed on upload)"
          className="w-full h-9 px-2.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-100"
        />
        <textarea
          rows={2}
          aria-label="Release notes"
          value={notesText}
          onChange={(e) => setNotesText(e.target.value)}
          placeholder="Release notes (one bullet per line)"
          className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
        />

        <button
          type="submit"
          disabled={busyId === 'create'}
          className="w-full h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white disabled:opacity-50"
        >
          {busyId === 'create' ? 'Creating...' : 'Create Draft Release'}
        </button>
      </form>

      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
          <Package className="w-3.5 h-3.5 text-sky-400" /> Release History ({releases.length})
        </h4>
        {releases.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center text-xs text-slate-400">
            No mobile releases recorded yet.
          </div>
        ) : (
          releases.map((rel) => (
            <div key={rel.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-bold text-slate-100">
                  v{rel.version_name} (Code {rel.version_code})
                </span>
                <div className="flex items-center gap-1">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      rel.release_status === 'published'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : rel.release_status === 'disabled'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {rel.release_status}
                  </span>
                  {rel.force_update && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold uppercase">
                      Mandatory
                    </span>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-slate-400 uppercase">
                {rel.channel} · {rel.track} · {rel.rollout_percentage}%
              </p>

              <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[10px] text-slate-300 break-all">
                <span className="font-sans text-emerald-400 font-semibold flex items-center gap-1 mb-0.5">
                  <ShieldCheck className="w-3 h-3" /> APK SHA-256
                </span>
                {rel.apk_sha256 || 'Not uploaded / not provided'}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <label className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-100 cursor-pointer flex items-center gap-1">
                  <Upload className="w-3 h-3 text-sky-400" />
                  <span>{busyId === `${rel.id}-apk` ? 'Uploading...' : 'APK'}</span>
                  <input
                    type="file"
                    accept=".apk"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUpload(rel.id, 'apk', f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-100 cursor-pointer flex items-center gap-1">
                  <Upload className="w-3 h-3 text-amber-400" />
                  <span>{busyId === `${rel.id}-aab` ? 'Uploading...' : 'AAB'}</span>
                  <input
                    type="file"
                    accept=".aab"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUpload(rel.id, 'aab', f);
                      e.target.value = '';
                    }}
                  />
                </label>
                {rel.release_status !== 'published' && (
                  <button
                    type="button"
                    disabled={busyId === `${rel.id}-publish`}
                    onClick={() => void handleAction(rel.id, 'publish')}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold flex items-center gap-1"
                  >
                    <Rocket className="w-3 h-3" /> Publish
                  </button>
                )}
                {rel.release_status === 'published' && (
                  <button
                    type="button"
                    disabled={busyId === `${rel.id}-unpublish`}
                    onClick={() => void handleAction(rel.id, 'unpublish')}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-semibold"
                  >
                    Unpublish
                  </button>
                )}
                {rel.release_status !== 'disabled' && (
                  <button
                    type="button"
                    disabled={busyId === `${rel.id}-disable`}
                    onClick={() => void handleAction(rel.id, 'disable')}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-700 text-white text-[11px] font-semibold flex items-center gap-1"
                  >
                    <Ban className="w-3 h-3" /> Disable
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2 text-xs">
        <h4 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Recent Update Events ({events.length})
        </h4>
        {events.length === 0 ? (
          <p className="text-[11px] text-slate-400">No update events logged yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {events.map((ev) => (
              <div key={ev.id} className="text-[11px] border-b border-slate-800/70 pb-1 flex items-center justify-between gap-2">
                <span className="font-mono text-sky-300 truncate">{ev.event_type}</span>
                <span className="text-slate-400 shrink-0">
                  {ev.channel} {ev.from_version_code ?? '?'}→{ev.to_version_code ?? '?'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
