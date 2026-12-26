import React, { useEffect, useState } from 'react';
import { Bell, Copy, Key, Lock, LogOut, Palette, RefreshCw, Server, Shield, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LayoutSelectorCard } from '../components/LayoutSelectorCard';
import { DEFAULT_URLS, envManager } from '../config/env';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/apiClient';
import {
  AppBuildMetadata,
  applyDirectAppUpdate,
  checkForAppUpdate,
  DirectUpdateInfo,
  getCurrentAppBuild,
  getRuntimeAppBuild,
} from '../services/appUpdateService';
import { offlineStore } from '../services/offlineStore';
import { secureStorage, SecureVaultSecurityInfo } from '../services/secureStorage';
import { getStoredThemeMode, setStoredThemeMode, ThemeMode } from '../theme/designTokens';
import { AppEnvironment, NotificationPreferences } from '../types';

export const SettingsScreen: React.FC<{
  updateInfo?: DirectUpdateInfo | null;
  onCheckForUpdate?: () => Promise<DirectUpdateInfo | null>;
  onApplyUpdate?: (info: DirectUpdateInfo) => Promise<void>;
  onToast: (type: 'info' | 'success' | 'error', message: string) => void;
}> = ({ updateInfo, onCheckForUpdate, onApplyUpdate, onToast }) => {
  const { user, isOnline, logout, updateLocalUser } = useAuth();
  const [localUpdateInfo, setLocalUpdateInfo] = useState<DirectUpdateInfo | null>(updateInfo || null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [env, setEnv] = useState<AppEnvironment>(envManager.getEnvironment());
  const [apiUrl, setApiUrl] = useState(envManager.getApiBaseUrl());
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    in_app_admin: true,
    in_app_team: true,
    in_app_workflow: true,
    email_digest: false,
  });
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKeySecret, setCreatedKeySecret] = useState<string | null>(null);

  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [revokeKeyTarget, setRevokeKeyTarget] = useState<any | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getStoredThemeMode());
  const [vaultInfo, setVaultInfo] = useState<SecureVaultSecurityInfo | null>(null);
  const [runtimeBuild, setRuntimeBuild] = useState<AppBuildMetadata | null>(null);

  useEffect(() => {
    secureStorage.getVaultSecurityInfo().then(setVaultInfo).catch(() => {});
    getRuntimeAppBuild().then(setRuntimeBuild).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    apiClient.getNotificationPreferences().then(setPrefs).catch(() => {});
    apiClient.getApiKeys().then(setApiKeys).catch(() => {});
  }, [isOnline]);

  const handleApplyServer = async () => {
    try {
      const normalized = await envManager.setConfiguration(env, apiUrl);
      setApiUrl(normalized);
      const health = await apiClient.getHealth(normalized);
      onToast('success', `Backend reachable (${health.status}): ${normalized}`);
    } catch (err: any) {
      onToast('error', err?.message || 'Invalid or unreachable backend URL');
    }
  };

  const handleTogglePref = async (key: keyof NotificationPreferences) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      await apiClient.updateNotificationPreferences({ [key]: next[key] });
      onToast('success', 'Notification preferences saved.');
    } catch (err: any) {
      onToast('error', err?.message || 'Failed to save preferences');
    }
  };

  const handleToggleAiConsent = async () => {
    const nextVal = !user?.aiConsent;
    try {
      if (nextVal) {
        await apiClient.grantConsent({ ai_consent: true });
      } else {
        await apiClient.withdrawConsent('ai_processing');
      }
      await updateLocalUser({ aiConsent: nextVal });
      onToast('success', `AI Processing consent ${nextVal ? 'enabled' : 'withdrawn'}.`);
    } catch (err: any) {
      onToast('error', err?.message || 'Consent update failed');
    }
  };

  const handleConfirmClearCache = async () => {
    setConfirmBusy(true);
    try {
      await offlineStore.clearUserCaches();
      setConfirmClearCache(false);
      onToast('success', 'Offline document metadata cache cleared.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setConfirmBusy(true);
    try {
      await apiClient.deleteAccount();
      setConfirmDeleteAccount(false);
      await logout();
    } catch (err: any) {
      onToast('error', err?.message || 'Deletion failed');
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleConfirmRevokeKey = async () => {
    if (!revokeKeyTarget) return;
    setConfirmBusy(true);
    try {
      await apiClient.revokeApiKey(revokeKeyTarget.id);
      setApiKeys(await apiClient.getApiKeys());
      onToast('success', `Revoked API key "${revokeKeyTarget.name}".`);
      setRevokeKeyTarget(null);
    } catch (err: any) {
      onToast('error', err?.message || 'Revoke failed');
    } finally {
      setConfirmBusy(false);
    }
  };

  const currentBuild = runtimeBuild ?? getCurrentAppBuild();
  const effectiveUpdate = updateInfo ?? localUpdateInfo;
  const installChannelLabel =
    currentBuild.installChannel === 'play_store'
      ? 'Google Play Store'
      : currentBuild.installChannel === 'direct_apk'
      ? 'Direct APK'
      : 'PWA / Web';

  const handleManualUpdateCheck = async () => {
    setCheckingUpdate(true);
    try {
      const next = onCheckForUpdate ? await onCheckForUpdate() : await checkForAppUpdate();
      if (next) {
        setLocalUpdateInfo(next);
        if (next.updateAvailable) {
          onToast('success', `Direct update v${next.latestVersion} is ready to apply.`);
        } else {
          onToast('info', `App is up to date (v${next.currentVersion} · Build ${next.currentVersionCode}).`);
        }
      }
    } catch (err: any) {
      onToast('error', err?.message || 'Unable to check for updates right now.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* App Version & Direct Push Updates */}
      <div className="glass-card rounded-2xl p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
            <RefreshCw className="w-4 h-4 text-sky-400" /> App Version &amp; Direct Updates
          </h3>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
              effectiveUpdate?.updateAvailable
                ? 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
            }`}
          >
            {effectiveUpdate?.updateAvailable ? `v${effectiveUpdate.latestVersion} Ready` : 'Up to Date'}
          </span>
        </div>

        <div className="glass-crystal rounded-xl p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">Installed Build</span>
            <span className="font-mono-code font-semibold">
              v{currentBuild.version} (Build {currentBuild.versionCode} · {currentBuild.commitSha})
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">Update Channel</span>
            <span className="font-semibold text-sky-300">GitHub Push Direct Sync</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">Install Channel</span>
            <span className="font-semibold text-[var(--text-primary)]">{installChannelLabel}</span>
          </div>
          {currentBuild.signingCertSha256 && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Signing Cert</span>
              <span className="font-mono-code text-[10px] text-emerald-400">
                {currentBuild.signingCertSha256.slice(0, 16)}…
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={checkingUpdate || !isOnline}
            onClick={handleManualUpdateCheck}
            className="flex-1 min-h-[44px] px-3 rounded-xl glass-pill font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>{checkingUpdate ? 'Checking...' : 'Check for Updates'}</span>
          </button>
          {effectiveUpdate?.updateAvailable && (
            <button
              type="button"
              onClick={() => {
                if (onApplyUpdate) {
                  void onApplyUpdate(effectiveUpdate);
                } else {
                  void applyDirectAppUpdate(effectiveUpdate);
                }
              }}
              className="flex-1 min-h-[44px] px-3 rounded-xl glass-btn-primary font-bold text-xs"
            >
              Update Now (v{effectiveUpdate.latestVersion})
            </button>
          )}
        </div>
      </div>

      {/* Mobile Interface Layout Switcher (4 Distinct Designs) */}
      <LayoutSelectorCard onToast={onToast} />

      {/* Appearance & Theme */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <h3 className="text-xs font-semibold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
          <Palette className="w-4 h-4 text-sky-400" /> Appearance &amp; Theme
        </h3>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Theme mode">
          {(['dark', 'light', 'system'] as ThemeMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setThemeMode(mode);
                setStoredThemeMode(mode);
                onToast('success', `Theme set to ${mode}.`);
              }}
              className={`min-h-[44px] py-2 rounded-xl text-xs font-semibold capitalize transition-all ${
                themeMode === mode ? 'glass-pill-active' : 'glass-pill'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* Secure Vault OS-Verified Attestation */}
      {vaultInfo && (
        <div className="glass-card rounded-2xl p-4 space-y-2 text-xs">
          <h3 className="text-xs font-semibold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-emerald-400" /> Session Vault Protection
          </h3>
          <div className="glass-crystal rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Backend</span>
              <span className="font-mono-code font-semibold">{vaultInfo.storageBackend}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Hardware-Backed Keys</span>
              <span className={vaultInfo.hardwareBacked ? 'text-emerald-400 font-semibold' : 'text-[var(--text-secondary)] font-semibold'}>
                {vaultInfo.hardwareBacked ? 'Yes (Verified by OS)' : 'No (Software / OS Keychain)'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Security Level</span>
              <span className="font-mono-code">{vaultInfo.securityLevel}</span>
            </div>
          </div>
        </div>
      )}

      {/* API Environment */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <h3 className="text-xs font-semibold uppercase text-slate-400 flex items-center gap-1.5">
          <Server className="w-4 h-4 text-cyan-400" /> Shared Backend Environment
        </h3>
        <div className="grid grid-cols-3 gap-1.5">
          {(['production', 'staging', 'development'] as AppEnvironment[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setEnv(item);
                setApiUrl(DEFAULT_URLS[item]);
              }}
              className={`py-2 rounded-xl text-xs font-medium capitalize border ${
                env === item
                  ? 'bg-cyan-500/20 border-cyan-500 text-cyan-200'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="settings-api-url" className="block text-[11px] text-slate-400 mb-1">
            HTTPS Endpoint URL
          </label>
          <input
            id="settings-api-url"
            name="apiUrl"
            type="url"
            autoComplete="url"
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={handleApplyServer}
          className="w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
        >
          Save &amp; Verify HTTPS Endpoint
        </button>
      </div>

      {/* Notification Preferences */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <h3 className="text-xs font-semibold uppercase text-slate-400 flex items-center gap-1.5">
          <Bell className="w-4 h-4 text-indigo-400" /> Notification Preferences
        </h3>
        {(
          [
            ['in_app_workflow', 'Workflow & Job Alerts'],
            ['in_app_admin', 'Admin Announcements'],
            ['in_app_team', 'Workspace Activity'],
            ['email_digest', 'Email Digest'],
          ] as Array<[keyof NotificationPreferences, string]>
        ).map(([key, label]) => (
          <label key={key} htmlFor={`pref-${key}`} className="flex items-center justify-between text-xs py-1 text-slate-200 cursor-pointer">
            <span>{label}</span>
            <input
              id={`pref-${key}`}
              name={key}
              type="checkbox"
              disabled={!isOnline}
              checked={prefs[key]}
              onChange={() => handleTogglePref(key)}
            />
          </label>
        ))}
      </div>

      {/* Privacy & Consents */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <h3 className="text-xs font-semibold uppercase text-slate-400 flex items-center gap-1.5">
          <Shield className="w-4 h-4 text-emerald-400" /> Privacy &amp; Security
        </h3>
        <label htmlFor="settings-ai-consent" className="flex items-center justify-between text-xs py-1 text-slate-200 cursor-pointer">
          <span>AI Document Processing Consent</span>
          <input
            id="settings-ai-consent"
            name="aiConsent"
            type="checkbox"
            disabled={!isOnline}
            checked={Boolean(user?.aiConsent)}
            onChange={handleToggleAiConsent}
          />
        </label>
        <button
          type="button"
          onClick={() => setConfirmClearCache(true)}
          className="w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100"
        >
          Clear Offline Metadata Cache
        </button>
      </div>

      {/* Developer API Keys */}
      {isOnline && (
        <div id="developer-api-keys" className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
          <h3 className="text-xs font-semibold uppercase text-slate-400 flex items-center gap-1.5">
            <Key className="w-4 h-4 text-amber-400" /> Developer API Keys ({apiKeys.length})
          </h3>
          <div className="flex gap-2">
            <label htmlFor="settings-new-key-name" className="sr-only">
              API Key Name
            </label>
            <input
              id="settings-new-key-name"
              name="newApiKeyName"
              type="text"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Mobile Automation Key"
              className="flex-1 h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newKeyName.trim()) return;
                try {
                  const created = await apiClient.createApiKey(newKeyName.trim());
                  setNewKeyName('');
                  setApiKeys(await apiClient.getApiKeys());
                  const rawSecret = created.raw_key || created.api_key || created.key || null;
                  if (rawSecret) setCreatedKeySecret(String(rawSecret));
                  onToast('success', `Key created: ${created.key_prefix || 'saved'}`);
                } catch (err: any) {
                  onToast('error', err?.message || 'Key creation failed');
                }
              }}
              className="px-3.5 h-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
            >
              Create
            </button>
          </div>

          {createdKeySecret && (
            <div className="bg-emerald-950/50 border border-emerald-500/35 rounded-xl p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                <span>Copy API Key Secret (shown once)</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdKeySecret).catch(() => {});
                    onToast('info', 'API key copied to clipboard.');
                  }}
                  className="inline-flex items-center gap-1 text-emerald-200 underline"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
              </div>
              <p className="text-[11px] font-mono text-slate-100 break-all">{createdKeySecret}</p>
            </div>
          )}

          {apiKeys.map((k) => (
            <div key={k.id} className="flex items-center justify-between text-xs bg-slate-950 p-2.5 rounded-xl border border-slate-800">
              <div className="min-w-0">
                <span className="text-slate-100 font-medium truncate block">{k.name}</span>
                {k.key_prefix && <span className="text-[10px] font-mono text-slate-500">{k.key_prefix}…</span>}
              </div>
              <button
                type="button"
                onClick={() => setRevokeKeyTarget(k)}
                className="text-rose-400 hover:text-rose-300 font-medium shrink-0 ml-2"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Session & Danger Zone */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={logout}
          className="w-full h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>

        <button
          type="button"
          onClick={() => setConfirmDeleteAccount(true)}
          className="w-full h-11 rounded-xl bg-rose-950/50 border border-rose-500/35 text-rose-300 text-xs font-semibold flex items-center justify-center gap-2"
        >
          <Trash2 className="w-4 h-4" /> Delete Account Permanently
        </button>
      </div>

      <ConfirmDialog
        open={confirmClearCache}
        title="Clear Offline Cache?"
        message="This removes locally cached document metadata, usage snapshots, and job lists. Your cloud files remain safe."
        confirmLabel="Clear Cache"
        danger
        busy={confirmBusy}
        onConfirm={handleConfirmClearCache}
        onCancel={() => !confirmBusy && setConfirmClearCache(false)}
      />

      <ConfirmDialog
        open={Boolean(revokeKeyTarget)}
        title="Revoke Developer API Key?"
        message={
          revokeKeyTarget
            ? `Revoke "${revokeKeyTarget.name}"? Any scripts or automations using this key will immediately fail authentication.`
            : ''
        }
        confirmLabel="Revoke Key"
        danger
        busy={confirmBusy}
        onConfirm={handleConfirmRevokeKey}
        onCancel={() => !confirmBusy && setRevokeKeyTarget(null)}
      />

      <ConfirmDialog
        open={confirmDeleteAccount}
        title="Delete Account Permanently?"
        message="This permanently purges your user account, documents, projects, and API keys from the shared OmniDoc backend. This cannot be undone."
        confirmLabel="Delete Forever"
        danger
        busy={confirmBusy}
        onConfirm={handleConfirmDeleteAccount}
        onCancel={() => !confirmBusy && setConfirmDeleteAccount(false)}
      />
    </div>
  );
};
