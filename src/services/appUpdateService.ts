import { WebView } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { isNativePlatform } from './nativeBridge';

export type UpdateDeliveryMode = 'capacitor_ota_bundle' | 'live_pwa_reload' | 'signed_apk_install';

export interface AppBuildMetadata {
  version: string;
  versionCode: number;
  commitSha: string;
}

export interface OtaManifestFile {
  path: string;
  sha256: string;
  sizeBytes?: number;
}

export interface OtaManifest {
  appId: string;
  version: string;
  versionCode: number;
  commitSha: string;
  builtAt?: string;
  files: OtaManifestFile[];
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
  otaManifest?: OtaManifest | null;
  notes: string | null;
}

const TRUSTED_RELEASE_PREFIX = 'https://github.com/albin170/omnidoc-studio-mobile/releases/download/';
const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/albin170/omnidoc-studio-mobile/releases/latest';
const DOWNLOAD_CENTER_INDEX_URL = 'https://omnidoc-download-center.vercel.app/release-index.json';
const OTA_ORIGIN = 'https://omnidoc-studio-mobile.vercel.app';
const RELEASE_PAGE_FALLBACK = 'https://github.com/albin170/omnidoc-studio-mobile/releases';
const OTA_APPLIED_SHA_KEY = 'omnidoc_ota_applied_sha';

export function getCurrentAppBuild(): AppBuildMetadata {
  const version = typeof __APP_VERSION__ !== 'undefined' ? String(__APP_VERSION__) : '2.3.2';
  const versionCode =
    typeof __APP_VERSION_CODE__ !== 'undefined' && Number.isFinite(Number(__APP_VERSION_CODE__))
      ? Number(__APP_VERSION_CODE__)
      : 6;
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

export function isValidRelativeAssetPath(assetPath: string): boolean {
  if (!assetPath || typeof assetPath !== 'string') return false;
  if (assetPath.startsWith('/') || assetPath.includes('..') || assetPath.includes('//')) return false;
  return /^[A-Za-z0-9._/-]+$/.test(assetPath);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const ab = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(ab).set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', ab);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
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

function getStoredAppliedOtaSha(): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(OTA_APPLIED_SHA_KEY);
    }
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(OTA_APPLIED_SHA_KEY);
    }
  } catch {
    // ignore storage access issues
  }
  return null;
}

function setStoredAppliedOtaSha(sha: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(OTA_APPLIED_SHA_KEY, sha);
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(OTA_APPLIED_SHA_KEY, sha);
    }
  } catch {
    // ignore storage access issues
  }
}

export async function confirmNativeBundleHealthy(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const current = await WebView.getServerBasePath();
    if (current?.path && current.path.includes('ota-bundles')) {
      await WebView.persistServerBasePath();
    }
  } catch {
    // ignore WebView base path errors on web/test runtimes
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
      // fall through cleanly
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

  // Native Capacitor path 1: True Over-The-Air SHA-256 verified web bundle from Vercel
  try {
    const otaRes = await fetchWithTimeout(`${OTA_ORIGIN}/ota-manifest.json?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (otaRes.ok) {
      const manifest = (await otaRes.json()) as OtaManifest;
      const latestVersion = (manifest.version || current.version).trim();
      const latestVersionCode = Number.isFinite(Number(manifest.versionCode))
        ? Number(manifest.versionCode)
        : null;
      const latestCommitSha = typeof manifest.commitSha === 'string' ? manifest.commitSha.trim() : null;
      const hasIndex = Array.isArray(manifest.files) && manifest.files.some((f) => f.path === 'index.html');
      const appliedSha = getStoredAppliedOtaSha();

      const semverNewer = compareSemver(latestVersion, current.version) > 0;
      const codeNewer = latestVersionCode !== null && latestVersionCode > current.versionCode;
      const commitChanged = Boolean(
        latestCommitSha &&
          latestCommitSha !== 'dev' &&
          current.commitSha !== 'dev' &&
          latestCommitSha !== current.commitSha
      );

      if (hasIndex && (semverNewer || codeNewer || commitChanged) && latestCommitSha !== appliedSha) {
        return {
          currentVersion: current.version,
          currentVersionCode: current.versionCode,
          currentCommitSha: current.commitSha,
          latestVersion,
          latestVersionCode,
          latestCommitSha,
          updateAvailable: true,
          deliveryMode: 'capacitor_ota_bundle',
          checkedAt,
          releaseUrl: RELEASE_PAGE_FALLBACK,
          apkDownloadUrl: null,
          apkSha256: null,
          otaManifest: manifest,
          notes: 'Live Over-The-Air bundle ready for instant SHA-256 verified sync.',
        };
      }
    }
  } catch {
    // Fall through to signed APK release checks
  }

  // Native Capacitor path 2: Latest signed GitHub Release APK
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
  if (info.deliveryMode === 'capacitor_ota_bundle') {
    const manifest = info.otaManifest;
    if (!manifest || !Array.isArray(manifest.files) || !manifest.files.some((f) => f.path === 'index.html')) {
      throw new Error('OTA update manifest is incomplete or missing index.html.');
    }

    for (const file of manifest.files) {
      if (!isValidRelativeAssetPath(file.path) || !/^[a-f0-9]{64}$/i.test(file.sha256)) {
        throw new Error(`Invalid OTA manifest entry: ${file.path}`);
      }
    }

    const versionSegment = (manifest.commitSha || info.latestVersion || 'latest').replace(/[^A-Za-z0-9._-]/g, '');
    const bundleDir = `ota-bundles/${versionSegment}`;
    const cacheTag = encodeURIComponent(manifest.commitSha || info.latestVersion);

    const concurrency = 4;
    for (let i = 0; i < manifest.files.length; i += concurrency) {
      const batch = manifest.files.slice(i, i + concurrency);
      await Promise.all(
        batch.map(async (file) => {
          const res = await fetchWithTimeout(`${OTA_ORIGIN}/${file.path}?ota=${cacheTag}`, {
            cache: 'no-store',
          }, 20000);
          if (!res.ok) {
            throw new Error(`Failed to fetch OTA asset ${file.path} (HTTP ${res.status}).`);
          }
          const bytes = new Uint8Array(await res.arrayBuffer());
          const actualSha = await sha256Hex(bytes);
          if (actualSha !== file.sha256.toLowerCase()) {
            throw new Error(`SHA-256 verification failed for OTA asset ${file.path}.`);
          }
          await Filesystem.writeFile({
            directory: Directory.Data,
            path: `${bundleDir}/${file.path}`,
            data: uint8ToBase64(bytes),
            recursive: true,
          });
        })
      );
    }

    const { uri } = await Filesystem.getUri({
      directory: Directory.Data,
      path: bundleDir,
    });
    const nativePath = decodeURIComponent(uri.replace(/^file:\/\//, ''));
    setStoredAppliedOtaSha(manifest.commitSha || versionSegment);
    await WebView.setServerBasePath({ path: nativePath });
    return;
  }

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
