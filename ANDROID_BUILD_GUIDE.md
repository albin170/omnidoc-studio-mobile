# OmniDoc Studio Mobile — Android Build & Emulator Guide

**App ID:** `studio.omnidoc.mobile` · **Version:** `2.4.0` (`versionCode: 7`)  
**Android Toolchain Verified:** Gradle `9.7.1` · AGP `8.7.2` · `compileSdk 35` · `targetSdk 35` · `minSdk 23` · Play App Update `2.1.0`

---

## 1. Prerequisites & Verified Workstation Paths

| Tool | Required Version | Verified Path / Version |
| :--- | :--- | :--- |
| Node.js | 20+ (LTS) | `v24.16.0` |
| JDK | Eclipse Temurin JDK 21 (`21.0.13+9`) | `C:\Users\Dell\.gradle\jdks\temurin-21\jdk-21.0.13+9` |
| Android SDK | Platform 35, Build-Tools `36.0.0` | `C:\Users\Dell\AppData\Local\Android\Sdk` |
| Gradle Wrapper | `9.7.1` | `android/gradlew.bat` |

> **JDK Note on Windows:** Do **not** point `JAVA_HOME` to Android Studio's bundled `jbr` when running headless PowerShell Gradle commands; always use Eclipse Temurin JDK 21 (`C:\Users\Dell\.gradle\jdks\temurin-21\jdk-21.0.13+9`). `android/build.gradle` enforces `org.jetbrains.kotlin:kotlin-stdlib*:1.8.22` across all subprojects so `:capacitor-cordova-android-plugins:checkDebugAndroidTestDuplicateClasses` compiles cleanly.

---

## 2. Environment Setup (PowerShell)

```powershell
$env:JAVA_HOME = 'C:\Users\Dell\.gradle\jdks\temurin-21\jdk-21.0.13+9'
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\emulator;$env:Path"
```

---

## 3. Web Quality Gates, Build & Capacitor Android Sync

```powershell
npm install
npm run typecheck
npm run lint
npm test
npm run build
npx cap sync android
```

---

## 4. Gradle CLI Tests, Debug/AndroidTest & Signed Release Build

```powershell
cd android
$env:OMNIDOC_KEYSTORE_FILE = "$env:USERPROFILE\.omnidoc-signing\omnidoc-release.jks"
$env:OMNIDOC_KEYSTORE_PASSWORD = '<YOUR_KEYSTORE_PASSWORD>'
$env:OMNIDOC_KEY_ALIAS = 'omnidocrelease'
$env:OMNIDOC_KEY_PASSWORD = '<YOUR_KEY_PASSWORD>'
.\gradlew.bat --no-daemon testDebugUnitTest assembleDebug assembleDebugAndroidTest assembleRelease bundleRelease
```

### Verified Outputs (`v2.4.0`, `BUILD SUCCESSFUL`)
- `testDebugUnitTest`: **6/6** JUnit tests passed (`ExampleUnitTest` 1 + `AppUpdaterLogicTest` 2 + `SecureVaultLogicTest` 3; 0 failures, 0 errors, 0 skipped).
- `assembleDebug` & `assembleDebugAndroidTest`: **PASS** (`BUILD SUCCESSFUL in 5m58s`).
- Signed release APK (`omnidoc-studio-v2.4.0.apk`) & AAB (`omnidoc-studio-v2.4.0.aab`) are produced and cryptographically verified via GitHub Actions [`.github/workflows/release-android.yml`](.github/workflows/release-android.yml).

---

## 5. Emulator / Device Testing & GitHub Actions Runner

- **Local Workstation Status:** `adb.exe` and `emulator.exe` exist locally, but no Android AVD system image is downloaded locally (`emulator -list-avds` empty). Create a **Pixel 6 / Pixel 7 (API 34+)** AVD in Android Studio Device Manager or attach a USB-debugging handset to run `connectedDebugAndroidTest` locally.
- **Automated CI Emulator Verification:** `.github/workflows/android-build.yml` runs `./gradlew --no-daemon connectedDebugAndroidTest` on `reactivecircus/android-emulator-runner@v2` (API 34, `arm64-v8a`, `pixel_6`).
- **Deep Link Testing via ADB:**
  ```powershell
  adb shell am start -a android.intent.action.VIEW -d "omnidoc://workspaces" studio.omnidoc.mobile
  ```
