import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileLayout } from '../components/MobileLayout';
import { SettingsScreen } from '../screens/SettingsScreen';
import {
  applyDirectAppUpdate,
  checkForAppUpdate,
  compareSemver,
  DirectUpdateInfo,
  isTrustedApkUpdateUrl,
} from '../services/appUpdateService';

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

describe('Direct In-App Update Delivery Pipeline', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('compares semantic versions accurately', () => {
    expect(compareSemver('2.3.1', '2.3.0')).toBe(1);
    expect(compareSemver('2.3.1', '2.3.1')).toBe(0);
    expect(compareSemver('2.3.0', '2.4.0')).toBe(-1);
  });

  it('validates APK download URLs strictly against official GitHub Releases origin', () => {
    expect(
      isTrustedApkUpdateUrl(
        'https://github.com/albin170/omnidoc-studio-mobile/releases/download/v2.3.1/omnidoc-studio-v2.3.1.apk'
      )
    ).toBe(true);
    expect(isTrustedApkUpdateUrl('https://evil.example.com/omnidoc.apk')).toBe(false);
    expect(
      isTrustedApkUpdateUrl(
        'https://github.com/albin170/omnidoc-studio-mobile/releases/download/v2.3.1/omnidoc-studio-v2.3.1.aab'
      )
    ).toBe(false);
  });

  it('detects new GitHub-pushed PWA commits via /version.json', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          appId: 'studio.omnidoc.mobile',
          version: '2.3.1',
          versionCode: 5,
          commitSha: '999aaaa',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result = await checkForAppUpdate({
      native: false,
      currentBuild: { version: '2.3.1', versionCode: 5, commitSha: '111bbbb' },
    });

    expect(result.updateAvailable).toBe(true);
    expect(result.deliveryMode).toBe('live_pwa_reload');
    expect(result.latestCommitSha).toBe('999aaaa');
  });

  it('detects newer signed Android APK releases from GitHub Releases API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          tag_name: 'v2.4.0',
          html_url: 'https://github.com/albin170/omnidoc-studio-mobile/releases/tag/v2.4.0',
          body: '- **Version Code:** `6`\n- **APK SHA-256:** `abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789`',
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
      currentBuild: { version: '2.3.1', versionCode: 5, commitSha: 'abc1234' },
    });

    expect(result.updateAvailable).toBe(true);
    expect(result.deliveryMode).toBe('signed_apk_install');
    expect(result.latestVersion).toBe('2.4.0');
    expect(result.latestVersionCode).toBe(6);
    expect(result.apkDownloadUrl).toContain('omnidoc-studio-v2.4.0.apk');
  });

  it('refuses untrusted APK URLs when applying direct update', async () => {
    await expect(
      applyDirectAppUpdate({
        currentVersion: '2.3.1',
        currentVersionCode: 5,
        currentCommitSha: 'abc1234',
        latestVersion: '2.4.0',
        latestVersionCode: 6,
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
      currentVersion: '2.3.1',
      currentVersionCode: 5,
      currentCommitSha: 'abc1234',
      latestVersion: '2.3.2',
      latestVersionCode: 6,
      latestCommitSha: 'def5678',
      updateAvailable: true,
      deliveryMode: 'live_pwa_reload',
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

    expect(screen.getByText(/Update Available · v2\.3\.2/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Update Now/i }));
    expect(onApplyUpdate).toHaveBeenCalledTimes(1);

    render(<SettingsScreen updateInfo={sampleUpdate} onApplyUpdate={vi.fn()} onToast={vi.fn()} />);
    expect(screen.getByText(/GitHub Push Direct Sync/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Check for Updates/i })).toBeTruthy();
  });
});
