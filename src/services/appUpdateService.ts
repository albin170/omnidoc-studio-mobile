import { isNativePlatform } from './nativeBridge';

export type UpdateDeliveryMode = 'live_pwa_reload' | 'signed_apk_install';

export interface AppBuildMetadata {
  version: string;
  versionCode: number;
  commitSha: string;
}

export interface DirectUpdateInfo {
  currentVersion: string;
  currentVersionCode: number;
  currentCommitSha: string;
  latestVersion: string;
  latestVersionCode: number | null;
  latestCommitSha: string | null;
  updateAvailable: boolean;
  deliveryMode: UpdateDeliveryMode;
  checkedAt: string;
  releaseUrl: string;
  apkDownloadUrl: string | null;
  apkSha256: string | null;
  notes: string | null;
}

const TRUSTED_RELEASE_PREFIX = 'https://github.com/albin170/omnidoc-studio-mobile/releases/download/';
const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/albin170/omnidoc-studio-mobile/releases/latest';
const DOWNLOAD_CENTER_INDEX_URL = 'https://omnidoc-download-center.vercel.app/release-index.json';
const RELEASE_PAGE_FALLBACK = 'https://github.com/albin170/omnidoc-studio-mobile/releases';

export function getCurrentAppBuild(): AppBuildMetadata {
  const version = typeof __APP_VERSION__ !== 'undefined' ? String(__APP_VERSION__) : '2.3.1';
  const versionCode =
    typeof __APP_VERSION_CODE__ !== 'undefined' && Number.isFinite(Number(__APP_VERSION_CODE__))
      ? Number(__APP_VERSION_CODE__)
      : 5;
  const commitSha = typeof __APP_COMMIT_SHA__ !== 'undefined' ? String(__APP_COMMIT_SHA__) : 'dev';
  return { version, versionCode, commitSha };
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function isTrustedApkUpdateUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith(TRUSTED_RELEASE_PREFIX) && url.toLowerCase().endsWith('.apk');
}

function parseVersionCodeFromBody(body: string | null | undefined): number | null {
  if (!body) return null;
  const match = body.match(/Version\s+Code[:\s*`]+(\d+)/i);
  return match ? Number.parseInt(match[1], 10) : null;
}

function parseApkShaFromBody(body: string | null | undefined): string | null {
  if (!body) return null;
  const match = body.match(/APK\s+SHA-256[:\s*`]+([a-fA-F0-9]{64})/i);
  return match ? match[1].toLowerCase() : null;
}

async function fetchWithTimeout(input: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkForAppUpdate(options?: {
  native?: boolean;
  currentBuild?: AppBuildMetadata;
}): Promise<DirectUpdateInfo> {
  const current = options?.currentBuild ?? getCurrentAppBuild();
  const native = options?.native ?? isNativePlatform();
  const checkedAt = new Date().toISOString();

  if (!native) {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.update())
        .catch(() => {});
    }

    try {
      const res = await fetchWithTimeout(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const remote = (await res.json()) as {
          version?: string;
          versionCode?: number;
          commitSha?: string;
        };
        const latestVersion = (remote.version || current.version).trim();
        const latestVersionCode = Number.isFinite(Number(remote.versionCode))
          ? Number(remote.versionCode)
          : null;
        const latestCommitSha = typeof remote.commitSha === 'string' ? remote.commitSha.trim() : null;

        const semverNewer = compareSemver(latestVersion, current.version) > 0;
        const codeNewer = latestVersionCode !== null && latestVersionCode > current.versionCode;
        const commitChanged = Boolean(
          latestCommitSha &&
            latestCommitSha !== 'dev' &&
            current.commitSha !== 'dev' &&
            latestCommitSha !== current.commitSha
        );

        return {
          currentVersion: current.version,
          currentVersionCode: current.versionCode,
          currentCommitSha: current.commitSha,
          latestVersion,
          latestVersionCode,
          latestCommitSha,
          updateAvailable: semverNewer || codeNewer || commitChanged,
          deliveryMode: 'live_pwa_reload',
          checkedAt,
          releaseUrl: RELEASE_PAGE_FALLBACK,
          apkDownloadUrl: null,
          apkSha256: null,
          notes: commitChanged || semverNewer || codeNewer ? 'New cloud build pushed to GitHub & Vercel.' : null,
        };
      }
    } catch {
      // fall through cleanly to up-to-date snapshot
    }

    return {
      currentVersion: current.version,
      currentVersionCode: current.versionCode,
      currentCommitSha: current.commitSha,
      latestVersion: current.version,
      latestVersionCode: current.versionCode,
      latestCommitSha: current.commitSha,
      updateAvailable: false,
      deliveryMode: 'live_pwa_reload',
      checkedAt,
      releaseUrl: RELEASE_PAGE_FALLBACK,
      apkDownloadUrl: null,
      apkSha256: null,
      notes: null,
    };
  }

  // Native Capacitor path: poll latest signed GitHub Release first, then verified Download Center catalog
  try {
    const ghRes = await fetchWithTimeout(GITHUB_LATEST_RELEASE_URL, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (ghRes.ok) {
      const rel = (await ghRes.json()) as {
        tag_name?: string;
        html_url?: string;
        body?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const tag = String(rel.tag_name || '').trim();
      const latestVersion = tag.replace(/^v/i, '').split('-')[0] || current.version;
      const latestVersionCode = parseVersionCodeFromBody(rel.body);
      const apkAsset = (rel.assets || []).find((a) => String(a.name || '').toLowerCase().endsWith('.apk'));
      const candidateApkUrl = apkAsset?.browser_download_url || null;
      const apkDownloadUrl = isTrustedApkUpdateUrl(candidateApkUrl) ? candidateApkUrl : null;
      const apkSha256 = parseApkShaFromBody(rel.body);
      const releaseUrl = rel.html_url || RELEASE_PAGE_FALLBACK;

      const updateAvailable = Boolean(
        apkDownloadUrl &&
          ((latestVersionCode !== null && latestVersionCode > current.versionCode) ||
            compareSemver(latestVersion, current.version) > 0)
      );

      return {
        currentVersion: current.version,
        currentVersionCode: current.versionCode,
        currentCommitSha: current.commitSha,
        latestVersion,
        latestVersionCode,
        latestCommitSha: null,
        updateAvailable,
        deliveryMode: 'signed_apk_install',
        checkedAt,
        releaseUrl,
        apkDownloadUrl,
        apkSha256,
        notes: rel.body || null,
      };
    }
  } catch {
    // Fallback to Download Center verified index below
  }

  try {
    const dcRes = await fetchWithTimeout(`${DOWNLOAD_CENTER_INDEX_URL}?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (dcRes.ok) {
      const catalog = (await dcRes.json()) as {
        releases?: Array<{
          version?: string;
          versionCode?: number | null;
          htmlUrl?: string;
          notes?: string | null;
          apk?: { downloadUrl?: string | null; sha256?: string | null } | null;
        }>;
      };
      const latest = catalog.releases?.[0];
      if (latest) {
        const latestVersion = (latest.version || current.version).trim();
        const latestVersionCode =
          latest.versionCode !== null && latest.versionCode !== undefined
            ? Number(latest.versionCode)
            : null;
        const candidateApkUrl = latest.apk?.downloadUrl || null;
        const apkDownloadUrl = isTrustedApkUpdateUrl(candidateApkUrl) ? candidateApkUrl : null;
        const updateAvailable = Boolean(
          apkDownloadUrl &&
            ((latestVersionCode !== null && latestVersionCode > current.versionCode) ||
              compareSemver(latestVersion, current.version) > 0)
        );

        return {
          currentVersion: current.version,
          currentVersionCode: current.versionCode,
          currentCommitSha: current.commitSha,
          latestVersion,
          latestVersionCode,
          latestCommitSha: null,
          updateAvailable,
          deliveryMode: 'signed_apk_install',
          checkedAt,
          releaseUrl: latest.htmlUrl || RELEASE_PAGE_FALLBACK,
          apkDownloadUrl,
          apkSha256: latest.apk?.sha256 || null,
          notes: latest.notes || null,
        };
      }
    }
  } catch {
    // keep safe no-update fallback
  }

  return {
    currentVersion: current.version,
    currentVersionCode: current.versionCode,
    currentCommitSha: current.commitSha,
    latestVersion: current.version,
    latestVersionCode: current.versionCode,
    latestCommitSha: null,
    updateAvailable: false,
    deliveryMode: 'signed_apk_install',
    checkedAt,
    releaseUrl: RELEASE_PAGE_FALLBACK,
    apkDownloadUrl: null,
    apkSha256: null,
    notes: null,
  };
}

export async function applyDirectAppUpdate(info: DirectUpdateInfo): Promise<void> {
  if (info.deliveryMode === 'signed_apk_install') {
    if (!isTrustedApkUpdateUrl(info.apkDownloadUrl)) {
      throw new Error('Refusing untrusted APK download URL outside the official OmniDoc releases repository.');
    }
    if (typeof window !== 'undefined') {
      window.open(info.apkDownloadUrl!, '_system', 'noopener,noreferrer');
    }
    return;
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      reg?.waiting?.postMessage({ type: 'PURGE_CACHES' });
      navigator.serviceWorker.controller?.postMessage({ type: 'PURGE_CACHES' });
    } catch {
      // ignore SW message errors
    }
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    } catch {
      // ignore cache API errors
    }
  }

  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}
