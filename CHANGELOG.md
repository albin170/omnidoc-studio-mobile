# Changelog — OmniDoc Studio Mobile

## [2.6.0] — Complete Web-to-Mobile Feature Parity (`versionCode: 12`)

- **New Parity Modules (All 4 Layouts + Dark/Light):**
  - **AI PDF Studio (`AiPdfStudioScreen.tsx` + `aiPdfService.ts`):** Generate multi-chapter AI PDFs, import PDFs, chat-edit with checkbox diff review, spelling/grammar correction scan, expand/regenerate chapters, insert architecture/flowchart diagrams, grounded Q&A with page citations, version restore, and PDF/DOCX/PPTX export via `/api/v1/ai-pdf/*`.
  - **Templates Gallery (`TemplatesHubScreen.tsx` + `templatesData.ts`):** Starter + cloud templates (`/api/v1/templates`) for Word, Slides, and Sheets with instant search and category filters.
  - **AURON Utility Tools (`OmniToolsScreen.tsx`):** All 8 offline client-side utilities — Word/Char counter, PDF page counter, JSON formatter/validator, CSV viewer, line diff compare, SHA-256/SHA-1 file hash, filename casing converter, and local heuristic text assist.
  - **Intelligence & Labs (`IntelligenceHubScreen.tsx`):** Real document health check, quality score & grade, duplicate project finder with delete, smart search, and spreadsheet formula library.
  - **Workflow Pipelines (`WorkflowStudioScreen.tsx`):** 3 real multi-stage pipelines (Audit & Conversion, Compliance & Hash, Quick PDF Archive) with live stage execution, output export, JSON transformation receipt, and cloud workflow save/list (`/api/v1/workflows`).
  - **Plans & Quotas (`PlansScreen.tsx`):** Usage metrics + admin policy gate + live published plans (`/api/v1/plans`) with Monthly/Annual billing switcher.
  - **Global Command Palette (`CommandPaletteModal.tsx`):** Header search icon across all 4 layouts + `Ctrl+K` / `Cmd+K` jump-to launcher.
- **Upgraded Existing Modules:**
  - **Global UI Config & Policy Enforcement (`App.tsx`, `MobileLayout.tsx`):** Dismissible global admin announcement banner, maintenance mode banner, and backend `disabled_modules` / entitlement guards.
  - **AI Assistant (`AiAssistantScreen.tsx`):** Added Multi/Autonomous modes, Agent Roster & Providers tab (`/agents`, `/agents/providers`), and Run History tab (`/agents/history`).
  - **Library (`LibraryScreen.tsx`):** Added Cloud Project Version History modal with one-tap Restore (`/projects/{id}/versions`).
  - **Notifications (`NotificationsScreen.tsx`):** Added Direct Inbox tab (mark read, reply, archive) and Support Thread history tab.
  - **Workspaces (`WorkspacesScreen.tsx`):** Added inline Workspace Rename, outgoing Pending Invitations (resend/revoke), and edit/delete controls for your own chat messages.
  - **Admin Console (`AdminScreen.tsx`):** Expanded to 4 tabs — Telemetry & Users (with Create User + dynamic feature toggles from `/admin/features`), Announcements (create/archive), Messages (send direct message + sent history), and Mobile Releases.

## [2.5.2] — Complete Android/Web Shortcut Icons, Monochrome Themed Icon & APK Updater Precedence (`versionCode: 11`)

- **High-DPI Splash Screens & Android 12+ SplashScreen Theme:** Added missing `xxhdpi`/`xxxhdpi` portrait & landscape AURON splash screens in `scripts/generate-auron-icons.py` and configured `windowSplashScreenBackground`, `windowSplashScreenAnimatedIcon`, and `postSplashScreenTheme` in `styles.xml`.
- **Android 13+ Monochrome Themed Icon & Cleanup:** Removed stale default Android robot `drawable-v24/ic_launcher_foreground.xml`, added `drawable/ic_launcher_monochrome.xml` (AURON vector silhouette inside the 66dp safe zone), and wired `<monochrome>` into both `ic_launcher.xml` and `ic_launcher_round.xml`.
- **PWA Shortcut Cache Busting:** Bumped `sw.js` cache to `auron-mobile-pwa-v3`, synced `public/favicon.svg` from `public/brand/auron-emblem.svg`, split `any`/`maskable` entries in `manifest.webmanifest` on `#080D18`, and added `?v=252` icon links in `index.html`.
- **Native APK Updater Precedence (`appUpdateService.ts`):** When `ota-manifest.json` reports a higher native `versionCode`, defer OTA fallback and check GitHub Releases / Download Center first so users receive the signed APK upgrade containing native icon/splash/plugin changes.

## [2.5.1] — Official AURON Launcher Icons, Splash Screens & CI Rate-Limit Isolation (`versionCode: 10`)

- **Native AURON App Icons & Splash Screens (`scripts/generate-auron-icons.py`):** Regenerated all Android `mipmap-{mdpi..xxxhdpi}` (`ic_launcher`, `ic_launcher_round`, transparent adaptive `ic_launcher_foreground` at 62% safe-zone scale), `ic_launcher_background` (`#080D18`), Android splash screens (`drawable*/splash.png`), PWA icons (`pwa-192.png`, `pwa-512.png`, `apple-touch-icon.png`), and iOS `AppIcon-512@2x.png` (`1024x1024` opaque) directly from the official `public/brand/auron-emblem.svg`.
- **Shared Backend CI Fix (`omnidoc-studio/backend/tests/conftest.py`):** Reset in-memory rate-limit counters between pytest tests (`clear_rate_limits()`) so CI no longer hits `429 Too Many Requests` across the full 167-test suite.

## [2.5.0] — AURON Rebrand, Multi-Device Adaptation & AURON Assistant Across 5 Studios (`versionCode: 9`)

- **AURON Brand Evolution (`soulframe.origin`):** Adopted official AURON brand identity (`src/services/brandConfig.ts`, `src/components/AuronBrand.tsx`, `public/brand/*.svg`, `public/favicon.svg`, `index.html`, `manifest.webmanifest`, Android `strings.xml`), rebranding visible UI strings exclusively to **AURON** (`Intelligent Document Technology`, tagline `Beyond Documents. Beyond Limits.`, attribution `Developed by soulframe.origin`) while preserving internal technical identifiers (`studio.omnidoc.mobile`, `omnidoc://`, backend API paths) for seamless in-place phone upgrades.
- **AURON Hybrid Intelligence Across 5 Mobile Studios:** Added `src/services/auronService.ts` (`/api/v1/auron/{status,summarize,extract,classify,correct,analyze,ask-document,chat}`) and mobile-friendly `src/components/AuronAssistantPanel.tsx` slide-over sheet wired into **PDF Studio**, **Word Studio** (with Review & Apply suggested text), **Slides Studio**, **Excel Sheets Studio**, and **OCR & Image Studio**.
- **Multi-Device Adaptive System:** Added `src/services/deviceService.ts` classifying `mobile`/`tablet`/`laptop`/`desktop` + `compactHeight` at boot (`src/main.tsx`) with compact-viewport auth spacing.
- **Verification:** Added `src/tests/auron.test.tsx`; aligned `AuthScreen` test heading to `AURON`.

## [2.4.1] — In-App Google Sign-In via Chrome Custom Tabs & Automatic Return (`versionCode: 8`)

- **Android In-App Chrome Custom Tabs (`InAppAuthPlugin.java` + `androidx.browser:browser:1.8.0`):** Launches Google OAuth inside an in-app Custom Tab overlay styled to `#080D18` within the current `MainActivity` task so completing or cancelling Google Sign-In returns directly into OmniDoc Studio Mobile instead of leaving the user stuck on the web app in an external browser.
- **Backend Mobile OAuth Callback (`omnidoc-studio/backend/app/api/v1/auth.py`):** Added validated `mobile_redirect_uri` support to `GET /api/v1/auth/google/start` (embedded in signed `state` JWT) and `GET /api/v1/auth/google/callback` (mints single-use 60s `MobileAuthCode` and redirects straight to `omnidoc://auth/callback?code=...` or `?oauth_error=...`), preserving 100% compatibility with existing web Google Sign-In.
- **Automatic Return & Error Handling (`AuthScreen.tsx`, `AuthContext.tsx`, `nativeBridge.ts`, `apiClient.ts`):** Exchanges the one-time code cleanly inside both native `appUrlOpen` and PWA `/mobile/auth/callback`, enters the dashboard immediately, and shows localized notices for cancelled or denied Google sign-ins.

## [2.4.0] — Four Distinct Layouts, Full Studio Parity, Google Play + Direct APK Updater & Admin Release Manager (`versionCode: 7`)

### Four Genuinely Distinct Mobile UI Layouts
- Added `MobileLayoutVariant` (`minimal` | `liquid_glass` | `professional` | `creative`) in `src/theme/designTokens.ts` with `localStorage` + Capacitor `Preferences` persistence (`omnidoc_mobile_layout_v1`), `data-layout` document attribute, and `useLayoutVariant()` hook.
- Built structurally distinct navigation shells (`src/components/MobileLayout.tsx`) and dashboard compositions (`src/screens/DashboardScreen.tsx`):
  - **Minimal:** Borderless header with horizontal top underline tabs & airy single-column list.
  - **Liquid Glass:** Frosted topbar, hero card, 2x3 studio grid & floating pill bottom dock.
  - **Professional:** Collapsible left navigation rail, KPI strip, compact studio bar & tabular vault/jobs ledger.
  - **Creative:** Asymmetric header, bento mosaic hero, studio ribbon & split dock with central `+` Quick Studio Launcher FAB.
- Added miniature wireframe preview picker (`src/components/LayoutSelectorCard.tsx`) in `SettingsScreen.tsx` supporting Dark/Light/System themes across all four layouts.

### Feature Parity Completions
- **PDF Studio (`src/engines/pdfService.ts`, `src/screens/PdfStudioScreen.tsx`):** Added `parsePageSpec`, `extractPdfPages`, `addWatermarkToPdf`, `addPageNumbersToPdf`, `Extract Pages` panel (`1,3,5-7`), and `Password Protect (AES-256)` via backend `POST /api/v1/tools/pdf/protect`.
- **PowerPoint Slides (`src/screens/SlidesStudioScreen.tsx`):** Added `Templates` modal backed by `/api/v1/templates` with 1-tap apply and admin-only `"Save & Publish"` official template creation.
- **Google OAuth (`src/screens/AuthScreen.tsx`):** Checks `GET /api/v1/auth/google/status` and renders `"Continue with Google"` when enabled on the backend.
- **Document Restore (`src/services/apiClient.ts`):** Added `restoreDocument()` calling `POST /api/v1/documents/{id}/restore`.

### Unified Google Play + Direct APK Updates & Admin Release Manager
- **Shared Backend (`omnidoc-studio/backend`):** Added `MobileRelease` & `MobileReleaseEvent` models, RLS `GLOBAL_TABLES` registration, Alembic migration `a9c0d1e2f3a4_add_mobile_releases_tables.py`, schemas, and `app/api/v1/mobile_releases.py` (published-only manifest, HMAC-SHA256 signed artifact downloads, telemetry events, admin CRUD/upload/publish/unpublish/disable with `AuditEvent` logging).
- **Android Native Updater (`AppUpdaterPlugin.java`, `AppUpdaterLogic.java`, `AppUpdaterLogicTest.java`):** Added Google Play In-App Updates (`com.google.android.play:app-update:2.1.0`, Flexible & Immediate), runtime install-channel & signing-certificate reporting, streaming APK download with SHA-256 + package ID + signing-cert verification, and `FileProvider` `ACTION_VIEW` installer launch (`REQUEST_INSTALL_PACKAGES`).
- **Update UX (`src/components/UpdateModal.tsx`, `src/services/appUpdateService.ts`, `src/App.tsx`):** Added release notes, download size, SHA-256 verification badge, live download progress, mandatory update enforcement (hiding `Later`/close), permission guidance, and persistent dismissal for optional updates.
- **Admin Release Manager (`MobileReleaseManagerPanel.tsx` on Web, `MobileReleaseManagerSection.tsx` + tabbed `AdminScreen.tsx` on Mobile):** Server-verified admin release creation, APK/AAB uploads, publish/unpublish/disable actions, and update event telemetry without ever exposing signing keys to clients.
- **Verification:** `162/162` backend pytest, `49/49` Vitest (6 files), `6/6` Android JUnit (`ExampleUnitTest` + `AppUpdaterLogicTest` + `SecureVaultLogicTest`), `0` TypeScript/ESLint errors, and `0` production `npm audit` vulnerabilities.

## [2.3.0] — Website-Matched UI/UX, 5-Tab Navigation, Interactive PDF Text Editing & CI/Link Verification (`versionCode: 4`)

### Website-Matched Design System & Mobile-First Navigation
- Added centralized design tokens (`src/theme/designTokens.ts`) and website-matched glassmorphism styles (`src/index.css`: Obsidian `#080D18` + `#101A2C`, Electric Azure `#2563EB`/`#3B82F6`/`#38BDF8`, Selective Crimson `#FF3366`/`#EF4444`, `Space Grotesk` display + `Inter` + `IBM Plex Mono`, Dark/Light/System theme selector, and folded-prism `OmniDocLogo`).
- Reorganized primary bottom navigation (`MobileLayout.tsx`, `src/App.tsx`) into **`Dashboard` | `Documents` | `Tools` | `Workspace` | `Profile`** plus a slide-over Navigation Drawer, Escape/Android back-button layering, and verified HTTPS App Links (`omnidoc-studio-jet.vercel.app` & `omnidoc-studio-mobile.vercel.app`).

### Studio, Document Library & Shared Backend Enhancements
- **Document Library (`LibraryScreen.tsx` + `PATCH /api/v1/documents/{id}`):** Added 5 sort options, List/Grid toggle, inline cloud document rename, and multi-select batch Download/Share/Delete.
- **Interactive PDF Text Editing (`PdfStudioScreen.tsx` + `pdfService.ts`):** Added `extractPageTextItems()` and `applyPdfModifications()` allowing per-span text editing/deletion with underlying PDF content-stream scrubbing.
- **Image Studio (`OcrImageStudioScreen.tsx` + `imageEngine.ts`):** Added custom width/height resize with aspect ratio lock, 90° rotation, and high-contrast B&W document scan enhancement.

### Security, Links & CI/CD Fixes
- Corrected `ios/App/App/SecureVaultPlugin.swift` to return `hardwareBacked: false` for `kSecClassGenericPassword` Keychain items (avoiding false Secure Enclave claims).
- Served `/.well-known/assetlinks.json` and `/.well-known/apple-app-site-association` directly with `Content-Type: application/json; charset=utf-8` on both `omnidoc-studio-jet.vercel.app` and `omnidoc-studio-mobile.vercel.app`.
- Fixed `.github/workflows/android-build.yml` emulator job to use KVM-accelerated `ubuntu-latest` (`x86_64`, API 34) + release signing verification, fixed `.github/workflows/release-ios.yml` (`-destination 'generic/platform=iOS Simulator'`, IPA upload & optional TestFlight), and fixed `.github/workflows/release-android.yml` `signingCertificateSha256` extraction and dynamic SDK parsing.

## [2.2.0] — Android R8 Release, iOS Platform & GitHub Release Automation (`versionCode: 3`)

### Android Production Build & R8 Minification
- Enabled R8 code shrinking (`minifyEnabled true`) and resource shrinking (`shrinkResources true`) in `android/app/build.gradle` with Capacitor 7 & `SecureVaultPlugin` keep rules in `android/app/proguard-rules.pro`, reducing signed `omnidoc-studio-v2.2.0.apk` to **`3,271,703` bytes (`3.12 MB`)** and `omnidoc-studio-v2.2.0.aab` to **`4,076,727` bytes (`3.89 MB`)**.
- Verified signatures via `apksigner` (`v1 + v2`) and `jarsigner`, generated real artifact checksums (`SHA256SUMS.txt` & `release-manifest.json`), and bumped `versionCode 3` / `versionName "2.2.0"`.

### iOS Capacitor Platform & Apple Keychain Bridge
- Added `@capacitor/ios@^7.4.4` and native Xcode workspace (`ios/App/`), configured `Info.plist` privacy usage descriptions, file sharing, `omnidoc://` URL scheme, Associated Domains (`applinks:omnidoc-studio-jet.vercel.app`), `1024x1024` opaque `AppIcon`, and implemented `SecureVaultPlugin.swift` + `OmniDocBridgeViewController.swift` using Apple Security Keychain.
- Updated `src/services/secureStorage.ts` to support `'ios_keychain'` alongside `'android_keystore'` and `'web_session'` (Vitest expanded to **32/32**).
- Documented exact Apple Developer signing requirements in [`IOS_DEPLOYMENT_GUIDE.md`](IOS_DEPLOYMENT_GUIDE.md).

### Automated Release Pipelines
- Added [`.github/workflows/release-android.yml`](.github/workflows/release-android.yml) (version validation, quality gates, secret-backed keystore signing, `apksigner`/`jarsigner` checks, `SHA256SUMS.txt` + `release-manifest.json`, GitHub Release upload, post-release asset reachability check, and Download Center dispatch).
- Added [`.github/workflows/release-ios.yml`](.github/workflows/release-ios.yml) (`macos-14` iOS Simulator check + conditional signed archive/IPA export when Apple secrets are present).

## [2.1.0] — Security Remediation, Integrity, Workspaces & Release Readiness (`versionCode: 2`)

### Critical Security Remediations
- **Resolved High/Critical Dependency Advisories (`npm audit` -> 0 vulnerabilities):** Replaced `xlsx@0.18.5` with `@datalens-tech/xlsx@^0.20.3`, added `"overrides": { "image-size": "^2.2.0" }`, added `pako@^2.1.0` + `@types/pako`, ESLint 9 (`eslint.config.js`), and upgraded Vitest (`^5.1.2`).
- **Fixed Backend AI Consent Opt-Out (`omnidoc-studio/backend/app/api/v1/auth.py`):** Registration now accurately stores optional `ai_consent` (`false` by default in `AuthScreen.tsx`) rather than forcing `granted=True`, while still rejecting missing mandatory Terms/Privacy with HTTP `422`.
- **Replaced Token-in-URL Deep Links with Verified App Links & One-Time Code Exchange:** Added `<intent-filter android:autoVerify="true">` for `https://omnidoc-studio-jet.vercel.app/mobile` in `AndroidManifest.xml`, strict `parseDeepLinkUrl()` route allowlist and embedded-token rejection in `nativeBridge.ts`, and backend single-use `/api/v1/auth/mobile-code` + `/api/v1/auth/mobile-code/exchange` endpoints.
- **Hardened JWT & Android Keystore Lifecycles (`secureStorage.ts`, `SecureVaultCrypto.java`, `SecureVaultPlugin.java`):** Enforced JWT structure + fail-closed `exp` validation, added hardware `KeyInfo` reporting and automatic corrupted/invalidated key recovery, and added auxiliary WebCrypto key storage.
- **Encrypted User-Scoped Offline Store (`src/services/offlineStore.ts`):** Documents, jobs, usage, entitlements, and processing history are now encrypted per SHA-256-hashed user namespace with WebCrypto AES-GCM 256-bit keys, TTL expiration, and tamper fail-closed recovery.

### Genuine Engines, Memory Streaming & Reliability
- **Genuine Destructive PDF Content Redaction (`src/engines/pdfRedactionService.ts`, `PdfStudioScreen.tsx`):** Added real `FlateDecode` / Form XObject decompression, literal/escaped/hex + `TJ` kerning array scrubbing, metadata/annotation removal, raster/AcroForm warnings, and post-save binary + PDF.js extraction verification.
- **API Client Hardening (`src/services/apiClient.ts`):** Fixed early timer/abort cleanup before body read completion, added `computePayloadDigest` to project dedupe keys, added sliced 64 KB SHA-256 `computeFileIdentityKey` on uploads, and sanitized backend error text.
- **Chunked Native Streaming & Memory Safety (`src/services/nativeBridge.ts`, `LibraryScreen.tsx`, `pdfService.ts`, `imageService.ts`):** Switched `saveFileToDevice` & `shareDocumentFile` to 384 KB Base64 chunks with abort partial-file cleanup and `OmniDocShare` purge, URI-first camera captures, canvas buffer zeroing in `finally`, and fixed Digital Twin `PAGES` `[object Object]` display.
- **Conversion Output Validation (`src/engines/converter.ts`, `ConversionStudioScreen.tsx`):** Added ZIP `PK\x03\x04` and magic-byte output validation (`validateConversionOutput`) plus `device` vs `cloud` fidelity badges.

### New Mobile Capabilities
- **OCR & Image Studio (`src/screens/OcrImageStudioScreen.tsx`, `src/engines/ocrService.ts`, `src/engines/imageService.ts`):** Added on-device PDF text + Cloud `/tools/invoke` `extract_fields` / Digital Twin OCR workflow with multi-page scan queue, `.txt`/`.docx` export, image compression/resizing, and PDF-to-PNG rendering.
- **Team Workspaces (`src/screens/WorkspacesScreen.tsx`, `apiClient.ts`):** Added full 15-endpoint `/workspaces/*` integration (pending invitations, shared documents, members/roles, team chat).
- **Server-Verified Admin Portal & Entitlement Controls (`src/screens/AdminScreen.tsx`):** Enforced live `GET /api/v1/admin/me` verification on mount plus organization plan selector and user entitlement overrides.

### Testing, CI/CD & Signed Release Verification
- Added `.github/workflows/mobile-ci.yml` (`postgres:16-alpine` integration + frontend security/lint/test/build) and `.github/workflows/android-build.yml` (`reactivecircus/android-emulator-runner@v2` API 34 instrumentation tests).
- Expanded Vitest to **31/31** passing tests (4 files), live FastAPI E2E to **16/16** checks (`scripts/run-backend-e2e.mjs`), backend PG/storage integration to **5/5** pytest cases, backend auth/consent to **4/4**, and Android JVM unit tests to **4/4** (`ExampleUnitTest` + 3 `SecureVaultLogicTest` crypto tests).
- Fixed Kotlin transitive stdlib duplicate class alignment (`1.8.22` in `android/build.gradle`), added `MainActivityInstrumentedTest.java`, and generated & cryptographically verified signed `app-release.apk` (`6,656,312` bytes, `apksigner` v1+v2 verified) and `app-release.aab` (`5,999,438` bytes, `jarsigner` verified).

---

## [2.0.0] — Parity, Security & UX Release

### Security & Core Infrastructure
- **Resolved `pdfjs-dist` CVE (`GHSA-hq66-cqwq-w95j`):** Upgraded `pdfjs-dist` from `^5.3.31` to `^6.5.438` using `pdfjs-dist/legacy/build/pdf.mjs` and Vite-bundled `pdfjs-dist/legacy/build/pdf.worker.min.mjs`.
- **Streaming Downloads & Request Hardening (`src/services/apiClient.ts`):** Added `res.body.getReader()` streaming progress, `AbortSignal` cancellation, mutation deduplication, and response shape validation.
- **Android Deep Links (`omnidoc://`):** Added `appUrlOpen` routing across `nativeBridge.ts`, `AuthContext.tsx`, and `App.tsx`.
- **Favicon Asset:** Added `public/favicon.svg`.

### New & Upgraded Document Studios
- **Word Studio (`WordStudioScreen.tsx`), PowerPoint Studio (`SlidesStudioScreen.tsx`), Excel Sheets Studio (`SheetsStudioScreen.tsx`), PDF Studio (`PdfStudioScreen.tsx`), Conversion Studio (`ConversionStudioScreen.tsx`), Library Preview (`LibraryScreen.tsx`), and `ConfirmDialog.tsx`.**
