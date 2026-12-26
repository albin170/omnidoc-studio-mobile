# OmniDoc Studio Mobile — Testing & Verification Report

**Target Repository:** `c:\Users\Dell\Documents\omnidoc-studio-mobile` (`v2.4.0`, `versionCode: 7`)  
**Shared Backend Reference:** `c:\Users\Dell\Documents\omnidoc-studio`

---

## 1. Automated Verification Summary (`v2.4.0`)

| Suite / Artifact | Command | Scope | Observed Result |
| :--- | :--- | :--- | :--- |
| TypeScript Check | `npm run typecheck` (`tsc --noEmit`) | Strict type checking across `src/` | **PASS** (0 errors) |
| ESLint Check | `npm run lint` (`eslint src`) | ESLint 9 + `typescript-eslint` across `src/` | **PASS** (0 errors) |
| Vitest Unit, Engine & UI Suite | `npm test` (`vitest run`) | 6 test files (`appUpdate`, `authAndSecurity`, `documentsAndNetwork`, `layouts`, `studiosEngines`, `uiComponents`) | **PASS (49/49 tests across 6 files)** |
| Production Mobile Web Bundle | `npm run build` (`tsc -b && vite build`) | 1,939 modules + local `pdf.worker.min-B5Yc7dP4.mjs` (`1,327.59 kB`) | **PASS (`18.02s`)** |
| Production Web App Build | `npm run build` (`omnidoc-studio`) | 3,137 modules incl. `MobileReleaseManagerPanel.tsx` | **PASS (`5.29s`)** |
| Dependency Security Audit | `npm audit --omit=dev` | Production dependency tree | **PASS (0 vulnerabilities)** |
| Full Backend Pytest Suite | `python -m pytest -q` (`omnidoc-studio/backend`) | Auth, consent, RLS, tenant isolation, documents, workspaces, mobile releases | **PASS (162 passed, 8 warnings, 6m09s)** |
| Capacitor Sync | `npx cap sync` | Syncs `dist/` assets & 9 Capacitor plugins (Android + iOS) | **PASS (`1.729s`)** |
| Android JVM Unit Tests | `.\gradlew.bat --no-daemon testDebugUnitTest` | `ExampleUnitTest` (1) + `AppUpdaterLogicTest` (2) + `SecureVaultLogicTest` (3) | **PASS (6/6, 0 failures, 0 skipped)** |
| Android Debug & AndroidTest Builds | `.\gradlew.bat --no-daemon assembleDebug assembleDebugAndroidTest` | Compiles `AppUpdaterPlugin` (`play:app-update:2.1.0`), debug APK & instrumentation APK | **PASS (`BUILD SUCCESSFUL in 5m58s`)** |

---

## 2. Vitest Suite Breakdown (6 Files, 49/49 Passed)

1. **`src/tests/appUpdate.test.tsx` (10 tests):** Semver comparison, trusted APK URL allowlist (GitHub Releases + signed backend `/api/v1/mobile-releases/.../download`), OTA bundle SHA-256 verification/abort, `/mobile-releases/manifest` optional & mandatory resolution, `UpdateModal` mandatory hide-`Later` enforcement, `MobileLayout` update banner, and `SettingsScreen` update card.
2. **`src/tests/layouts.test.tsx` (3 tests):** Structurally distinct `MobileLayout` shells (`minimal`, `liquid_glass`, `professional`, `creative`), distinct `DashboardScreen` compositions, `LayoutSelectorCard` `localStorage` persistence, and Dark/Light theme coexistence.
3. **`src/tests/authAndSecurity.test.ts` (10 tests):** HTTPS URL enforcement & loopback rules, `SecureVault` session lifecycle, strict JWT structure & fail-closed `exp` validation, global `401` session wipe, automatic JWT rotation on `changePassword`, explicit `2026.1` AI consent opt-out/opt-in payloads, deep-link route allowlist & embedded-token rejection (`parseDeepLinkUrl`), and mutation deduplication / `renameProject`.
4. **`src/tests/documentsAndNetwork.test.ts` (11 tests):** Magic-byte & structure validation, retry recovery, `ApiError` sanitization, streaming `downloadDocument`, `AbortSignal`, `401` abort wipe, project update dedupe, sliced 64 KB SHA-256 upload fingerprint, encrypted per-user `offlineStore` isolation/TTL/tamper recovery, and chunked native save/cancellation.
5. **`src/tests/studiosEngines.test.ts` (9 tests):** PDF merge/split/rotate/delete/duplicate/insertBlank/reorder/compress/annotations/search, `parsePageSpec`, `extractPdfPages`, `addWatermarkToPdf`, `addPageNumbersToPdf`, **genuine destructive PDF content-stream redaction**, malformed XLSX/PPTX & 25 MB size caps, `sanitizeHtml` & DOCX round-trip, spreadsheet formulas/sort/dedup, batch conversion/ZIP deduplication + magic-byte validation, and image resize math.
6. **`src/tests/uiComponents.test.tsx` (6 tests):** `AuthScreen` tabs & consents, `ConfirmDialog` accessibility, `MobileLayout` 5-tab shell & drawer, **`AdminScreen` server `/admin/me` `403` guard & `Mobile Releases` tab**, `WorkspacesScreen` RBAC viewer guard, and `LibraryScreen` sort/grid/rename/multi-select.

---

## 3. Live FastAPI Backend E2E Coverage (`scripts/run-backend-e2e.mjs` — 16/16 Passed)

1–12. Health check, User A register/login, profile/usage/entitlements, document upload/list/download integrity, User B cross-tenant `403`/`404` isolation, jobs lifecycle, cloud project create/rename (`PATCH`)/stale `expected_version` `409`/update (`PUT`)/versions, notifications & preferences, non-admin `/admin/telemetry` `403`, password change JWT rotation, admin portal login + telemetry, and logout JWT revocation (`401`).  
13. **AI Consent Opt-Out & Audit History:** Registers `ai_consent: false` user and confirms `/auth/me` + `/auth/consent/history` preserve `ai_processing: false` while `terms_and_conditions` is `true`.  
14. **Mobile One-Time Auth Code Exchange:** Creates opaque single-use code via `/auth/mobile-code`, exchanges via `/auth/mobile-code/exchange`, verifies replay returns `400`, and verifies untrusted `redirect_uri` returns `400`.  
15. **Workspace Collaboration & Cross-Org Isolation:** Creates workspace, uploads & shares document, posts workspace message, and asserts cross-org `tokenB` receives `403` on `/workspaces/{id}/members` and `/workspaces/{id}/documents`.  
16. **Tools Catalog & Local-AI RAG Index:** Verifies `/tools` listing and `/local-ai/rag/index/{doc_id}` indexing.

---

## 4. Android & PostgreSQL Runtime Verification Scope (Local vs. GitHub CI)

- **Local Workstation Verification:** Runs real JVM JUnit tests (`4/4` passing including 3 `SecureVaultCrypto` AES-256-GCM tests), full `assembleDebugAndroidTest` instrumentation APK packaging, signed release APK/AAB cryptographic verification (`apksigner` & `jarsigner`), and SQLite + `StorageVaultService` + mocked `SupabaseStorageAdapter` pytest suites.
- **Explicit Local Tooling Limitations:** Neither an Android Emulator AVD system image (`emulator -list-avds` empty) nor a local PostgreSQL server (`psql`/Docker absent) is installed on the local Windows workstation.
- **CI Coverage:** `.github/workflows/mobile-ci.yml` executes `test_postgres_and_storage_integration.py` against a live `postgres:16-alpine` service container (`postgresql+asyncpg`), and `.github/workflows/android-build.yml` executes `./gradlew --no-daemon connectedDebugAndroidTest` (`MainActivityInstrumentedTest` + `ExampleInstrumentedTest`) on `reactivecircus/android-emulator-runner@v2` (API 34).
