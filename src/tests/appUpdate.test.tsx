import React from 'react';
import { createHash } from 'node:crypto';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileLayout } from '../components/MobileLayout';
import { UpdateModal } from '../components/UpdateModal';
import { SettingsScreen } from '../screens/SettingsScreen';
import {
  applyDirectAppUpdate,
  checkForAppUpdate,
  compareSemver,
  DirectUpdateInfo,
  isTrustedApkUpdateUrl,
  isValidRelativeAssetPath,
} from '../services/appUpdateService';

const { writeFileMock, getUriMock, setServerBasePathMock } = vi.hoisted(() => ({
  writeFileMock: vi.fn().mockResolvedValue(undefined),
  getUriMock: vi
    .fn()
    .mockResolvedValue({ uri: 'file:///data/user/0/studio.omnidoc.mobile/files/ota-bundles/c0ffee1' }),
  setServerBasePathMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@capacitor/core', async () => {
  const actual = await vi.importActual<typeof import('@capacitor/core')>('@capacitor/core');
  return {
    ...actual,
    WebView: {
      setServerBasePath: setServerBasePathMock,
      persistServerBasePath: vi.fn().mockResolvedValue(undefined),
      getServerBasePath: vi.fn().mockResolvedValue({ path: '' }),
    },
  };
});

vi.mock('@capacitor/filesystem', async () => {
  const actual = await vi.importActual<typeof import('@capacitor/filesystem')>('@capacitor/filesystem');
  return {
    ...actual,
    Filesystem: {
      writeFile: writeFileMock,
      getUri: getUriMock,
    },
  };
});

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      email: 'member@omnidoc.test',
      fullName: 'OmniDoc Tester',
      role: 'user',
      planTier: 'pro',
      aiConsent: false,
    },
    isOnline: true,
    logout: vi.fn(),
    updateLocalUser: vi.fn(),
  }),
}));

vi.mock('../services/apiClient', () => ({
  apiClient: {
    getNotificationPreferences: vi.fn().mockResolvedValue({
      in_app_admin: true,
      in_app_team: true,
      in_app_workflow: true,
      email_digest: false,
    }),
    getApiKeys: vi.fn().mockResolvedValue([]),
  },
}));

describe('Direct In-App Update Delivery & OTA Bundle Sync', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('compares semantic versions accurately', () => {
    expect(compareSemver('2.3.2', '2.3.1')).toBe(1);
    expect(compareSemver('2.3.2', '2.3.2')).toBe(0);
    expect(compareSemver('2.3.0', '2.4.0')).toBe(-1);
  });

  it('validates APK download URLs and OTA relative paths strictly', () => {
    expect(
      isTrustedApkUpdateUrl(
        'https://github.com/albin170/omnidoc-studio-mobile/releases/download/v2.3.2/omnidoc-studio-v2.3.2.apk'
      )
    ).toBe(true);
    expect(
      isTrustedApkUpdateUrl(
        'https://omnidoc-studio-jet.vercel.app/api/v1/mobile-releases/rel-123/download?exp=9999999999&sig=abc'
      )
    ).toBe(true);
    expect(isTrustedApkUpdateUrl('https://evil.example.com/omnidoc.apk')).toBe(false);
    expect(isTrustedApkUpdateUrl('http://omnidoc-studio-jet.vercel.app/api/v1/mobile-releases/rel-123/download')).toBe(false);
    expect(isValidRelativeAssetPath('assets/index-123.js')).toBe(true);
    expect(isValidRelativeAssetPath('../escape.js')).toBe(false);
    expect(isValidRelativeAssetPath('/abs/path.js')).toBe(false);
  });

  it('detects new GitHub-pushed PWA commits via /version.json', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          appId: 'studio.omnidoc.mobile',
          version: '2.3.2',
          versionCode: 6,
          commitSha: '999aaaa',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result = await checkForAppUpdate({
      native: false,
      currentBuild: { version: '2.3.2', versionCode: 6, commitSha: '111bbbb' },
    });

    expect(result.updateAvailable).toBe(true);
    expect(result.deliveryMode).toBe('live_pwa_reload');
    expect(result.latestCommitSha).toBe('999aaaa');
  });

  it('detects, downloads, SHA-256 verifies, and applies OTA bundles inside native Capacitor WebView', async () => {
    const htmlContent = '<!doctype html><html><body>Updated OTA</body></html>';
    const htmlSha = createHash('sha256').update(htmlContent, 'utf8').digest('hex').toLowerCase();

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            appId: 'studio.omnidoc.mobile',
            version: '2.3.2',
            versionCode: 6,
            commitSha: 'c0ffee1',
            files: [{ path: 'index.html', sha256: htmlSha, sizeBytes: htmlContent.length }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(new Response(htmlContent, { status: 200 }));

    const update = await checkForAppUpdate({
      native: true,
      apiBaseUrl: '',
      currentBuild: { version: '2.3.2', versionCode: 6, commitSha: 'base123' },
    });

    expect(update.updateAvailable).toBe(true);
    expect(update.deliveryMode).toBe('capacitor_ota_bundle');

    await applyDirectAppUpdate(update);

    expect(writeFileMock).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'ota-bundles/c0ffee1/index.html',
        recursive: true,
      })
    );
    expect(setServerBasePathMock).toHaveBeenCalledWith({
      path: '/data/user/0/studio.omnidoc.mobile/files/ota-bundles/c0ffee1',
    });
  });

  it('aborts OTA bundle activation if an asset fails SHA-256 verification', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('tampered!', { status: 200 }));

    await expect(
      applyDirectAppUpdate({
        currentVersion: '2.3.2',
        currentVersionCode: 6,
        currentCommitSha: 'base123',
        latestVersion: '2.3.3',
        latestVersionCode: 7,
        latestCommitSha: 'deadbe1',
        updateAvailable: true,
        deliveryMode: 'capacitor_ota_bundle',
        checkedAt: '2026-11-30T14:50:00Z',
        releaseUrl: 'https://github.com/albin170/omnidoc-studio-mobile/releases',
        apkDownloadUrl: null,
        apkSha256: null,
        otaManifest: {
          appId: 'studio.omnidoc.mobile',
          version: '2.3.3',
          versionCode: 7,
          commitSha: 'deadbe1',
          files: [
            {
              path: 'index.html',
              sha256: '0000000000000000000000000000000000000000000000000000000000000000',
            },
          ],
        },
        notes: null,
      })
    ).rejects.toThrow(/SHA-256 verification failed/i);

    expect(setServerBasePathMock).not.toHaveBeenCalled();
  });

  it('prefers signed APK upgrade over OTA bundle when native versionCode increased', async () => {
    const htmlContent = '<!doctype html><html><body>v2.5.2</body></html>';
    const htmlSha = createHash('sha256').update(htmlContent, 'utf8').digest('hex').toLowerCase();

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            appId: 'studio.omnidoc.mobile',
            version: '2.5.2',
            versionCode: 11,
            commitSha: 'newapk1',
            files: [{ path: 'index.html', sha256: htmlSha, sizeBytes: htmlContent.length }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            tag_name: 'v2.5.2',
            html_url: 'https://github.com/albin170/omnidoc-studio-mobile/releases/tag/v2.5.2',
            body: '- **Version Code:** `11`\n- **APK SHA-256:** `1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef`',
            assets: [
              {
                name: 'omnidoc-studio-v2.5.2.apk',
                browser_download_url:
                  'https://github.com/albin170/omnidoc-studio-mobile/releases/download/v2.5.2/omnidoc-studio-v2.5.2.apk',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const result = await checkForAppUpdate({
      native: true,
      apiBaseUrl: '',
      currentBuild: { version: '2.5.0', versionCode: 9, commitSha: 'oldapk0' },
    });

    expect(result.updateAvailable).toBe(true);
    expect(result.deliveryMode).toBe('signed_apk_install');
    expect(result.latestVersion).toBe('2.5.2');
    expect(result.latestVersionCode).toBe(11);
    expect(result.apkDownloadUrl).toContain('omnidoc-studio-v2.5.2.apk');
  });

  it('detects newer signed Android APK releases when OTA manifest is unavailable', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            tag_name: 'v2.4.0',
            html_url: 'https://github.com/albin170/omnidoc-studio-mobile/releases/tag/v2.4.0',
            body: '- **Version Code:** `8`\n- **APK SHA-256:** `abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789`',
            assets: [
              {
                name: 'omnidoc-studio-v2.4.0.apk',
                browser_download_url:
                  'https://github.com/albin170/omnidoc-studio-mobile/releases/download/v2.4.0/omnidoc-studio-v2.4.0.apk',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const result = await checkForAppUpdate({
      native: true,
      apiBaseUrl: '',
      currentBuild: { version: '2.3.2', versionCode: 6, commitSha: 'abc1234' },
    });

    expect(result.updateAvailable).toBe(true);
    expect(result.deliveryMode).toBe('signed_apk_install');
    expect(result.latestVersion).toBe('2.4.0');
    expect(result.latestVersionCode).toBe(8);
    expect(result.apkDownloadUrl).toContain('omnidoc-studio-v2.4.0.apk');
  });

  it('refuses untrusted APK URLs when applying direct update', async () => {
    await expect(
      applyDirectAppUpdate({
        currentVersion: '2.3.2',
        currentVersionCode: 6,
        currentCommitSha: 'abc1234',
        latestVersion: '2.4.0',
        latestVersionCode: 7,
        latestCommitSha: null,
        updateAvailable: true,
        deliveryMode: 'signed_apk_install',
        checkedAt: '2026-11-30T14:00:00Z',
        releaseUrl: 'https://github.com/albin170/omnidoc-studio-mobile/releases',
        apkDownloadUrl: 'https://untrusted.example.org/payload.apk',
        apkSha256: null,
        notes: null,
      })
    ).rejects.toThrow(/untrusted APK download URL/i);
  });

  it('renders MobileLayout direct update banner and SettingsScreen update card', () => {
    const sampleUpdate: DirectUpdateInfo = {
      currentVersion: '2.3.2',
      currentVersionCode: 6,
      currentCommitSha: 'abc1234',
      latestVersion: '2.3.3',
      latestVersionCode: 7,
      latestCommitSha: 'def5678',
      updateAvailable: true,
      deliveryMode: 'capacitor_ota_bundle',
      checkedAt: '2026-11-30T14:00:00Z',
      releaseUrl: 'https://github.com/albin170/omnidoc-studio-mobile/releases',
      apkDownloadUrl: null,
      apkSha256: null,
      notes: 'Update ready',
    };
    const onApplyUpdate = vi.fn();
    const onDismissUpdate = vi.fn();

    render(
      <MobileLayout
        activeTab="dashboard"
        subView="none"
        title="OmniDoc Studio"
        isOnline={true}
        unreadNotifications={0}
        toast={null}
        updateBanner={sampleUpdate}
        onApplyUpdate={onApplyUpdate}
        onDismissUpdate={onDismissUpdate}
        onDismissToast={vi.fn()}
        onSelectTab={vi.fn()}
        onBack={vi.fn()}
        onOpenNotifications={vi.fn()}
      >
        <div>Body</div>
      </MobileLayout>
    );

    expect(screen.getByText(/Update Available · v2\.3\.3/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Update Now/i }));
    expect(onApplyUpdate).toHaveBeenCalledTimes(1);

    render(<SettingsScreen updateInfo={sampleUpdate} onApplyUpdate={vi.fn()} onToast={vi.fn()} />);
    expect(screen.getByText(/GitHub Push Direct Sync/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Check for Updates/i })).toBeTruthy();
  });

  it('resolves optional and mandatory updates from backend /mobile-releases/manifest API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          releaseId: 'rel-240',
          app: 'studio.omnidoc.mobile',
          versionName: '2.4.0',
          versionCode: 7,
          minimumVersionCode: 7,
          forceUpdate: true,
          releaseStatus: 'published',
          releaseNotes: ['Security hardening', 'Four distinct mobile layouts'],
          directApkUrl: '/api/v1/mobile-releases/rel-240/download?exp=9999999999&sig=deadbeef',
          sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          apkSizeBytes: 5120000,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await checkForAppUpdate({
      native: true,
      apiBaseUrl: 'https://omnidoc-studio-jet.vercel.app/api/v1',
      currentBuild: { version: '2.3.2', versionCode: 6, commitSha: 'abc1234', installChannel: 'direct_apk' },
    });

    expect(res.updateAvailable).toBe(true);
    expect(res.forceUpdate).toBe(true);
    expect(res.deliveryMode).toBe('signed_apk_install');
    expect(res.apkDownloadUrl).toBe(
      'https://omnidoc-studio-jet.vercel.app/api/v1/mobile-releases/rel-240/download?exp=9999999999&sig=deadbeef'
    );
    expect(res.releaseNotesList).toEqual(['Security hardening', 'Four distinct mobile layouts']);
  });

  it('shows Later on optional UpdateModal and hides Later/Close on mandatory updates', () => {
    const baseInfo: DirectUpdateInfo = {
      currentVersion: '2.3.2',
      currentVersionCode: 6,
      currentCommitSha: 'abc1234',
      latestVersion: '2.4.0',
      latestVersionCode: 7,
      forceUpdate: false,
      latestCommitSha: null,
      updateAvailable: true,
      deliveryMode: 'signed_apk_install',
      checkedAt: '2026-12-26T00:00:00Z',
      releaseUrl: 'https://github.com/albin170/omnidoc-studio-mobile/releases',
      apkDownloadUrl: 'https://github.com/albin170/omnidoc-studio-mobile/releases/download/v2.4.0/app.apk',
      apkSha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      apkSizeBytes: 5120000,
      releaseNotesList: ['New layouts'],
      notes: 'New layouts',
    };

    const { rerender } = render(
      <UpdateModal
        open
        updateInfo={baseInfo}
        downloadState={{ phase: 'idle', percent: 0, bytesDownloaded: 0, totalBytes: 0 }}
        onStartUpdate={vi.fn()}
        onCancelDownload={vi.fn()}
        onInstallReady={vi.fn()}
        onOpenPermissionSettings={vi.fn()}
        onDismissLater={vi.fn()}
      />
    );
    expect(screen.getByText('Later')).toBeTruthy();
    expect(screen.getByText(/bbbbbbbbbbbbbbbb/)).toBeTruthy();
    expect(screen.getByText('New layouts')).toBeTruthy();

    rerender(
      <UpdateModal
        open
        updateInfo={{ ...baseInfo, forceUpdate: true }}
        downloadState={{ phase: 'idle', percent: 0, bytesDownloaded: 0, totalBytes: 0 }}
        onStartUpdate={vi.fn()}
        onCancelDownload={vi.fn()}
        onInstallReady={vi.fn()}
        onOpenPermissionSettings={vi.fn()}
        onDismissLater={vi.fn()}
      />
    );
    expect(screen.queryByText('Later')).toBeNull();
    expect(screen.queryByLabelText('Close update dialog')).toBeNull();
    expect(screen.getByText(/Mandatory Security Update/i)).toBeTruthy();
  });
});
